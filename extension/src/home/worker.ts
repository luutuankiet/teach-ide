// The thread that reads the small files and owns the database: a full read takes long enough to
// freeze the editor. Started by home.ts. No editor code.
import { parentPort, workerData } from 'node:worker_threads';
import { MemoryStore, isDamage, openStore, type Store } from './database.ts';
import { readHome, type Reading } from './read.ts';
import type { Found } from './messages.ts';
import { indexOf, search, type SearchIndex } from './search.ts';
import { isUnchanged } from './sources.ts';

export type Setup = { folder: string; starterFile?: string; workerFile: string };
export type Question = { id: number; ask: 'load' | 'refresh' | 'search'; projects: string[]; shown: string | null; query?: string };
/** `body` is null when the answer is still the one with the digest `shown`, or when there is none yet. */
export type Reply = { id: number; body: string | null; digest: string | null; didRead: boolean; storage: Store['kind']; note: string | null; found?: Found; error?: string };

const { folder, starterFile, workerFile } = workerData as Setup;
const TRIES = 4;
let store: Store | null = null;
/** What search looks in: the last answer that was given. Its index is made by the first search. */
let newest: { body: string; digest: string; index?: SearchIndex } | null = null;
let note: string | null = null; // why the answer is kept in memory

function inMemory(e: unknown): Store {
  note = e instanceof Error ? e.message : String(e);
  try { store?.close(); } catch { /* it is given up */ }
  return store = new MemoryStore();
}

/** Runs `work` on the database: on a new file when this one is damaged, in memory when no file works. */
function withStore<T>(work: (store: Store) => T): T {
  try { return work(store ??= openStore(folder)); } catch (e) {
    if (!isDamage(e) || !store) return work(inMemory(e));
  }
  const damaged = store.number;
  try { store.close(); } catch { /* it is given up */ }
  store = null;
  try { return work(store = openStore(folder, damaged)); } catch (e) { return work(inMemory(e)); }
}

const scopeOf = (projects: string[]) => {
  const { HOME, USERPROFILE, XDG_CONFIG_HOME, GH_MD_EDITOR_HOME } = process.env;
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions(); // tries are counted per local day
  return JSON.stringify([projects, starterFile, HOME ?? USERPROFILE, XDG_CONFIG_HOME, GH_MD_EDITOR_HOME, timeZone]);
};

function readAndSave(scope: string, projects: string[]): Reading {
  for (let left = TRIES; ; left--) {
    const reading = readHome(projects, starterFile, workerFile);
    // Files that change all the time: show what was read. The next check reads them again.
    if (withStore((s) => s.save(scope, reading)) || left === 1) return reading;
  }
}

function answer({ id, ask, projects, shown }: Question): Reply {
  const scope = scopeOf(projects);
  const isCurrent = ask === 'load' || withStore((s) => isUnchanged(s.sources(scope)));
  const saved = isCurrent ? withStore((s) => s.load(scope)) : null;
  const found = saved ?? (ask === 'load' ? null : readAndSave(scope, projects));
  if (found && found.digest !== newest?.digest) newest = { body: found.body, digest: found.digest };
  return {
    id, body: found && found.digest !== shown ? found.body : null, digest: found?.digest ?? null,
    didRead: ask === 'refresh' && !saved, storage: store?.kind ?? 'memory', note,
  };
}

function searchReply({ id, projects, query }: Question): Reply {
  // A thread that was started again has given no answer yet.
  newest ??= withStore((s) => s.load(scopeOf(projects)));
  const found = newest ? search(newest.index ??= indexOf(JSON.parse(newest.body)), query ?? '') : { hits: [], total: 0, isExact: false, isNamed: false, noSuchName: null };
  return { id, body: null, digest: null, didRead: false, storage: store?.kind ?? 'memory', note, found };
}

parentPort!.on('message', (question: Question | 'close') => {
  if (question === 'close') {
    try { store?.close(); } finally { parentPort!.close(); }
    return;
  }
  let reply: Reply;
  try { reply = question.ask === 'search' ? searchReply(question) : answer(question); } catch (e) {
    reply = { id: question.id, body: null, digest: null, didRead: false, storage: store?.kind ?? 'memory', note, error: e instanceof Error ? e.message : String(e) };
  }
  parentPort!.postMessage(reply);
});
