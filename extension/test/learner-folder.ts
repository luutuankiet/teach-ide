// A temporary folder of an invented learner with an exercise in every state.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const graded = (day: string, verdict: string) => ({ ts: `2026-11-${day}T12:00:00.000Z`, eid: `e${day}`, event: 'graded', verdict });
const EXERCISES: Record<string, [level: string, rows: object[]]> = {
  'loops/01-count-up': ['intro', [graded('02', 'retry'), graded('03', 'pass')]],
  'loops/02-early-stop': ['core', [graded('04', 'retry'), graded('05', 'retry')]],
  'loops/03-nested': ['stretch', []],
  'strings/01-split': ['core', [graded('06', 'retry'), { ts: '2026-11-07T12:00:00.000Z', eid: 'm1', event: 'manual-complete' }]],
};

/** Until `end` is called the plugin's code sees only this folder. HOME too: the shared exercise folder is found through it. */
export function learnerFolder() {
  const folder = mkdtempSync(path.join(tmpdir(), 'learner-')), project = path.join(folder, 'shop');
  const put = (file: string, text: string) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };
  for (const [name, [difficulty, rows]] of Object.entries(EXERCISES)) {
    const dir = path.join(project, 'teaching-exercises', name);
    put(path.join(dir, 'ex.py'), 'pass\n');
    put(path.join(dir, '.grade', 'lesson.json'), JSON.stringify({ difficulty, pattern: 'A pattern' }));
    put(path.join(dir, '.grade', 'attempts.jsonl'), rows.map((row) => `${JSON.stringify(row)}\n`).join(''));
  }
  const before = { HOME: process.env.HOME, GH_MD_EDITOR_HOME: process.env.GH_MD_EDITOR_HOME };
  Object.assign(process.env, { HOME: folder, GH_MD_EDITOR_HOME: path.join(folder, 'home') });
  return { project, end() {
    for (const [name, value] of Object.entries(before)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
    rmSync(folder, { recursive: true });
  } };
}
