/**
 * Saving a file in gh-md-editor's `map/` folder, which several programs write at the same time.
 * `takeLock`, `removeStale`, `dropLeftovers` and `locked` are copied from gh-md-editor's
 * `server/map-data.mjs`. Both programs must use the same lock file and the same times: a second
 * way to lock would lose changes without any error.
 */
import { randomBytes } from 'node:crypto';
import { type Stats, promises as fs } from 'node:fs';
import path from 'node:path';
import { configHome, isObject } from '../../../plugin/skills/teach-ide/scripts/learner-core.mjs';

const LOCK_STALE_MS = 3000;
const LOCK_WAIT_MS = 6000; // longer than LOCK_STALE_MS, so a save outlives the lock of a killed process

/**
 * Why nothing was saved.
 * - `broken`: the file cannot be read or understood
 * - `stale`: the thing changed, or was deleted, since the caller read it
 * - `refused`: the change itself is not allowed
 * - `busy`: other programs kept the file locked
 */
export type MapWriteReason = 'broken' | 'stale' | 'refused' | 'busy';
export class MapWriteError extends Error {
  readonly reason: MapWriteReason;
  constructor(reason: MapWriteReason, message: string) {
    super(message);
    this.reason = reason;
  }
}
class LockLost extends Error {}

type Save = (text: string) => Promise<void>;
type Json = Record<string, unknown>;

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const codeOf = (e: unknown) => (e as NodeJS.ErrnoException)?.code;
const statOf = (file: string): Promise<Stats | null> => fs.stat(file).catch(() => null);

// The lock goes stale by age, not by process id: an id says nothing across containers that share a home.
async function takeLock(lock: string): Promise<string> {
  const token = randomBytes(12).toString('hex');
  const deadline = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    try {
      await fs.writeFile(lock, token, { flag: 'wx', mode: 0o600 });
      return token;
    } catch (e) { if (codeOf(e) !== 'EEXIST') throw e; }
    const seen = await statOf(lock);
    // Math.abs: a clock set back must not make a lock last for hours.
    if (seen && Math.abs(Date.now() - seen.mtimeMs) > LOCK_STALE_MS) await removeStale(lock, seen, token);
    if (Date.now() > deadline) throw new MapWriteError('busy', 'Another program is saving this file. Nothing was saved. Try again.');
    await sleep(15 + Math.random() * 25);
  }
}

// Two processes can both see the same stale lock, and the slower one would then
// remove the faster one's new lock. So move it aside, look, and put it back.
async function removeStale(lock: string, seen: Stats, token: string): Promise<void> {
  const aside = `${lock}.${token}.tmp`;
  try { await fs.rename(lock, aside); } catch { return; }
  const got = await statOf(aside);
  if (got && (got.ino !== seen.ino || got.mtimeMs !== seen.mtimeMs)) await fs.link(aside, lock).catch(() => {});
  await fs.unlink(aside).catch(() => {});
}

const holds = async (lock: string, token: string) => (await fs.readFile(lock, 'utf8').catch(() => null)) === token;

// Half-written files of a process that was killed while saving.
async function dropLeftovers(file: string): Promise<void> {
  const dir = path.dirname(file);
  for (const name of await fs.readdir(dir)) {
    if (!name.startsWith(`${path.basename(file)}.`) || !name.endsWith('.tmp')) continue;
    const st = await statOf(path.join(dir, name));
    if (st && Date.now() - st.mtimeMs > LOCK_STALE_MS) await fs.unlink(path.join(dir, name)).catch(() => {});
  }
}

// Runs `work(save)` under the lock of `file`. `save` replaces the file in one step, or throws
// LockLost when the lock was taken over (a laptop that slept, a very slow disk); then `work`
// runs again from a fresh read.
async function locked<T>(file: string, work: (save: Save) => Promise<T>): Promise<T> {
  const lock = `${file}.lock`;
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  for (let tries = 0; tries < 3; tries++) {
    const token = await takeLock(lock);
    const save: Save = async (text) => {
      const tmp = `${file}.${token}.tmp`;
      try {
        const handle = await fs.open(tmp, 'w', 0o600);
        try { await handle.writeFile(text); await handle.sync(); } finally { await handle.close(); }
        if (!(await holds(lock, token))) throw new LockLost();
        await fs.rename(tmp, file);
      } catch (e) { await fs.unlink(tmp).catch(() => {}); throw e; }
    };
    try {
      await dropLeftovers(file);
      return await work(save);
    } catch (e) {
      if (!(e instanceof LockLost)) throw e;
    } finally {
      if (await holds(lock, token)) await fs.unlink(lock).catch(() => {});
    }
  }
  throw new MapWriteError('busy', 'Other programs keep saving this file. Nothing was saved. Try again.');
}

// The raw file, or null when there is none. A broken one throws, so it is never written over.
async function readRaw(file: string, problemOf: (value: Json) => string | null): Promise<Json | null> {
  const broken = (what: string) => new MapWriteError('broken', `${file} ${what}. Nothing was saved. Repair the file or move it away.`);
  let text: string;
  try { text = await fs.readFile(file, 'utf8'); } catch (e) {
    if (codeOf(e) === 'ENOENT') return null;
    throw broken(`cannot be read (${codeOf(e) ?? e})`);
  }
  let value: unknown;
  // The parser's own message quotes the file, and the file holds private titles.
  try { value = JSON.parse(text); } catch { throw broken('is not valid JSON'); }
  const problem = isObject(value) ? problemOf(value as Json) : 'is not an object';
  if (problem) throw broken(problem);
  return value as Json;
}

// The name of each file in the sync record.
const SYNC_NAMES: Record<string, string> = { 'state.json': 'map-state', 'focus.json': 'focus' };

// True when the web IDE's sync record still lists entries for a file that is gone. The server puts
// such a file back at its next look. A save before that would make a file without those entries,
// and sync would then delete them on every computer. The record is only read, never written.
async function awaitsRestore(name: string): Promise<boolean> {
  let record: { docs?: Record<string, { entries?: Record<string, { gone?: boolean }> }> } | null;
  try { record = JSON.parse(await fs.readFile(path.join(configHome(), 'map', 'sync.json'), 'utf8')); } catch { return false; }
  const entries = record?.docs?.[SYNC_NAMES[name]]?.entries;
  // 'active' names the session in use; it is no session, so it is nothing to lose.
  return isObject(entries) && Object.entries(entries!).some(([key, entry]) => key !== 'active' && entry?.gone !== true);
}

// This process's own saves wait for each other here, not on the lock file.
const queues = new Map<string, Promise<unknown>>();

/**
 * Reads `map/<name>` again under its lock and saves what `change` returns. Nothing is written when
 * `change` throws or changes nothing. `change` can run twice, so it must do nothing but compute.
 */
export function changeMapFile<T extends Json>(name: string, empty: T, problemOf: (value: Json) => string | null, change: (now: T) => T): Promise<T> {
  const file = path.join(configHome(), 'map', name);
  const run = (queues.get(file) ?? Promise.resolve()).then(() => locked(file, async (save) => {
    const found = await readRaw(file, problemOf);
    if (!found && await awaitsRestore(name)) {
      throw new MapWriteError('refused', `${name} is missing, and gh-md-editor still has to put it back from its sync. Nothing was saved. Open gh-md-editor with sync on, wait a minute and try again.`);
    }
    const now = (found ?? empty) as T;
    const next = change(now);
    if (JSON.stringify(next) !== JSON.stringify(now)) await save(JSON.stringify(next, null, 2) + '\n');
    return next;
  }));
  queues.set(file, run.catch(() => {}));
  return run;
}
