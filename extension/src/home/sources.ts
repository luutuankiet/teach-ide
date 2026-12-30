// Which files and folders an answer was read from, and whether any of them changed. No editor code.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

export type Sources = Map<string, string>; // path to stamp
const READERS = ['readFileSync', 'readdirSync', 'statSync', 'existsSync', 'realpathSync'] as const;
const stat = fs.statSync;
const FRESH_MS = 50;

/** Time and size of a path. A missing one has a stamp too: it may appear later. */
export function stampOf(path: string): string {
  try {
    const { mtimeMs, ctimeMs, size, ino } = stat(path);
    return `${mtimeMs}:${ctimeMs}:${size}:${ino}`;
  } catch (e) { return String((e as NodeJS.ErrnoException).code); }
}

export const isUnchanged = (sources: Sources) => sources.size > 0 && [...sources].every(([path, stamp]) => stampOf(path) === stamp);

/**
 * Runs `read` and notes every path it looks at, each stamped before it is read. Following the calls
 * keeps this list right when the plugin reads one more file. `read` must be synchronous. It changes
 * `node:fs` for this thread while it runs, so call it only in the home's own worker.
 */
export function tracked<T>(read: () => T): { value: T; sources: Sources } {
  const sources: Sources = new Map();
  const note = (path: unknown) => {
    if (typeof path !== 'string' || sources.has(path)) return;
    const stamp = stampOf(path);
    // A second write in the same clock tick would leave the same stamp: such a file is read once more.
    const isFresh = Date.now() - Number(stamp.split(':')[1]) < FRESH_MS;
    sources.set(path, isFresh ? `${stamp}:fresh` : stamp);
  };
  const table = fs as unknown as Record<string, Function>;
  const originals = READERS.map((name) => [name, table[name]] as const);
  for (const [name, original] of originals) table[name] = Object.assign((...args: unknown[]) => { note(args[0]); return original(...args); }, original);
  syncBuiltinESMExports();
  try { return { value: read(), sources }; } finally {
    for (const [name, original] of originals) table[name] = original;
    syncBuiltinESMExports();
  }
}
