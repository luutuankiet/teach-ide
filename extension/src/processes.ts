// Is a terminal doing something, or is its shell only waiting for the next command?
import { execFile } from 'node:child_process';

const SHELLS = /^-?(ba|z|fi|da|k|mk|tc|c|a)?sh$|^-?(pwsh|nu|elvish|xonsh)$/;

/** Of these processes, the ones that run something: not a shell, or a shell with a program in it. `table` is `ps` output. */
export function busyIn(table: string, pids: number[]): number[] {
  const names = new Map<number, string>();
  const parents = new Set<number>();
  for (const line of table.split('\n')) {
    const [, pid, parent, name] = /^\s*(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(line) ?? [];
    if (!pid) continue;
    names.set(+pid, name.split('/').at(-1)!);
    parents.add(+parent);
  }
  return pids.filter((pid) => names.has(pid) && (parents.has(pid) || !SHELLS.test(names.get(pid)!)));
}

/** When the processes cannot be listed, all of them count as busy: better one question too many than lost work. */
export const busy = (pids: number[]) => new Promise<number[]>((done) => {
  if (!pids.length) return done([]);
  execFile('ps', ['-A', '-o', 'pid=,ppid=,comm='], { maxBuffer: 1 << 24 }, (error, table) => done(error ? pids : busyIn(table, pids)));
});
