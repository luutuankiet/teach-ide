// Exercises on disk, in the folder layout gh-md-editor uses. Read only, but for the attempts log.
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// @ts-ignore: plain JS shared with gh-md-editor
import { createScanner, pool, withinScope } from './lib/exercise-scan.mjs';
// @ts-ignore: plain JS shared with gh-md-editor
import { byTime, newEid, parseAttempts } from './lib/exercise-attempts.mjs';
// @ts-ignore: plain JS copied from gh-md-editor
import { entryFile } from './lib/web/server/exercise-entry.mjs';
// @ts-ignore: plain JS shared with the plugin
import { remember } from '../../plugin/skills/teach-ide/scripts/learner-core.mjs';

export interface Exercise { dir: string; topic: string; topicDir: string; name: string; entry: string | null; state: 'new' | 'attempted' | 'done'; tries: number; message?: string; lastSession?: string; /** The last check did not pass. */ missed: boolean }
interface Row { event?: string; verdict?: string; message?: string; session_id?: string | null }

export function summarise(log: string): Pick<Exercise, 'state' | 'tries' | 'message' | 'lastSession' | 'missed'> {
  const all: Row[] = byTime(parseAttempts(log));
  const undo = all.findLastIndex((r) => r.event === 'reopened');
  const rows = all.filter((r, i) => r.event !== 'reopened' && !(i < undo && r.event === 'manual-complete'));
  const gone = new Set(rows.filter((r) => r.event === 'chat-deleted').map((r) => r.session_id));
  const graded = rows.filter((r) => r.event === 'graded');
  const last = graded.at(-1);
  const done = rows.some((r) => r.event === 'manual-complete' || r.verdict === 'pass');
  return {
    state: rows.length === 0 ? 'new' : done ? 'done' : 'attempted', tries: graded.length, message: last?.message, missed: last?.verdict === 'retry',
    lastSession: last?.session_id && !gone.has(last.session_id) ? last.session_id : undefined,
  };
}

/** The file an exercise opens on: `entry` in its card, the README's `Entrypoint:` line, ex.*, the first visible file. */
export async function entrypoint(dir: string): Promise<string | null> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  return entryFile(dir, entries.sort((a, b) => (a.name < b.name ? -1 : 1))); // sorted: with two ex.* files it is always the same one
}

/** Where the task is written: the README, or without one the comment at the top of the entry file. */
export async function taskFile(dir: string): Promise<{ file: string; isReadme: boolean } | null> {
  const readme = path.join(dir, 'README.md');
  if ((await fs.stat(readme).catch(() => null))?.isFile()) return { file: readme, isReadme: true };
  const entry = await entrypoint(dir).catch(() => null);
  return entry ? { file: path.join(dir, entry), isReadme: false } : null;
}

const subfolders = async (dir: string) => (await fs.readdir(dir, { withFileTypes: true }).catch(() => [])).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name).sort();
const logFile = (dir: string) => path.join(dir, '.grade', 'attempts.jsonl');

export async function readExercise(dir: string): Promise<Exercise | null> {
  const entry = await entrypoint(dir).catch(() => null);
  if (!entry && !(await fs.stat(path.join(dir, '.grade')).catch(() => null))) return null;
  const topicDir = path.dirname(dir);
  return { dir, name: path.basename(dir), topicDir, topic: path.basename(topicDir), entry, ...summarise(await fs.readFile(logFile(dir), 'utf8').catch(() => '')) };
}

const scanner = createScanner();
/** With `exact`, one in a new folder is found without `fresh`, for one more look at each known folder. */
export async function exerciseDirs(folders: string[], fresh = false, exact = false): Promise<string[]> {
  const dirs = new Set<string>();
  for (const folder of folders) {
    const { roots, only } = await scanner.find(folder, fresh, exact);
    for (const root of roots) for (const topic of await subfolders(root)) for (const name of await subfolders(path.join(root, topic))) {
      const dir = path.join(root, topic, name);
      if (withinScope(dir, only)) dirs.add(dir);
    }
  }
  return [...dirs];
}
export const readExercises = async (dirs: string[]): Promise<Exercise[]> => (await pool(dirs, 16, readExercise)).filter(Boolean);
export const findExercises = async (folders: string[], fresh = false) => readExercises(await exerciseDirs(folders, fresh));

/** One line in one write, so another program appending at the same time cannot split it. */
export async function appendAttempt(dir: string, row: Row): Promise<void> {
  await fs.mkdir(path.join(dir, '.grade'), { recursive: true });
  await fs.appendFile(logFile(dir), JSON.stringify({ ts: new Date().toISOString(), eid: newEid(), ...row }) + '\n');
  remember(dir); // so the teach command finds it from every project
}

const projects = () => path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
export async function transcripts(sessionId: string): Promise<string[]> {
  if (!/^[A-Za-z0-9-]{8,128}$/.test(sessionId)) return [];
  const found: string[] = [];
  for (const project of await fs.readdir(projects()).catch(() => [])) {
    const file = path.join(projects(), project, `${sessionId}.jsonl`);
    if ((await fs.lstat(file).catch(() => null))?.isFile()) found.push(file);
  }
  return found;
}
export async function deleteTranscript(sessionId: string): Promise<void> {
  for (const file of await transcripts(sessionId)) {
    await fs.rm(file, { force: true });
    await fs.rm(file.slice(0, -'.jsonl'.length), { recursive: true, force: true });
  }
}

export function roadmapFolder(): string {
  const home = process.env.GH_MD_EDITOR_HOME ? path.join(process.env.GH_MD_EDITOR_HOME, 'config') : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'gh-md-editor');
  return path.join(home, 'roadmaps');
}

/** Roadmaps gh-md-editor keeps on this machine. Never written here. */
export async function readRoadmaps(): Promise<{ title: string; nodes: { title: string; state: string }[] }[]> {
  const dir = roadmapFolder();
  const read = async (name: string) => JSON.parse(await fs.readFile(path.join(dir, name), 'utf8').catch(() => 'null'));
  const out = [];
  for (const file of (await fs.readdir(dir).catch(() => [])).sort()) {
    const id = /^roadmap-([a-z0-9-]{1,40})\.json$/.exec(file)?.[1];
    if (!id) continue;
    try {
      const [map, progress] = [await read(file), (await read(`progress-${id}.json`)) ?? {}];
      out.push({ title: String(map.title ?? id), nodes: (map.nodes ?? []).map((n: { id: string; title?: string }) => ({ title: n.title ?? n.id, state: progress[n.id]?.state ?? 'new' })) });
    } catch { /* another program's file; skip what does not parse */ }
  }
  return out;
}
