// Follows folders made while the editor runs. On Linux the editor's own watcher reports only the first of several
// nested folders made at once, and never looks inside the rest, so an attempt saved there later would go unseen.
import { type FSWatcher, readdirSync, statSync, watch } from 'node:fs';
import path from 'node:path';
import { EX_SKIP } from './lib/exercise-scan.mjs';

// With the time it was made, as Linux gives a removed folder's number to the next one.
const identity = (dir: string): string | null => {
  try { const stat = statSync(dir); return stat.isDirectory() ? `${stat.ino} ${stat.birthtimeMs}` : null; } catch { return null; }
};

export class NewFolders {
  private readonly watched = new Map<string, { watcher: FSWatcher; id: string }>();
  private readonly onPath: (file: string) => void;
  /** `onPath` gets each path found, changed or removed in a followed folder. */
  constructor(onPath: (file: string) => void) { this.onPath = onPath; }

  /** Follows a path if it is a folder, with all folders in it now or later. Lets go of one that is gone. */
  follow(dir: string): void {
    const id = identity(dir);
    const known = this.watched.get(dir);
    if (known && known.id === id) return;
    if (known) for (const [at, { watcher }] of this.watched) if (at === dir || at.startsWith(dir + path.sep)) { watcher.close(); this.watched.delete(at); }
    if (id === null || EX_SKIP.has(path.basename(dir))) return;
    try {
      const watcher = watch(dir, (_event, name) => { if (name) this.found(path.join(dir, name)); });
      watcher.on('error', () => {}); // the folder went away; its parent reports that
      this.watched.set(dir, { watcher, id });
      for (const name of readdirSync(dir)) this.found(path.join(dir, name)); // after watching, so nothing is missed in between
    } catch { /* gone again, or not readable */ }
  }

  private found(file: string): void {
    this.onPath(file);
    this.follow(file);
  }

  dispose(): void {
    for (const { watcher } of this.watched.values()) watcher.close();
    this.watched.clear();
  }
}
