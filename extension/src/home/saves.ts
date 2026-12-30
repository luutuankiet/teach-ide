// The one place where the exercise home writes the learner's files: marks by hand, later map pins and focus sessions.
import { appendAttempt } from '../exercises';
import type { HomeData } from './data';
import type { Save } from './messages';
// @ts-ignore: plain JS shared with the plugin
import { readExercise } from '../../../plugin/skills/teach-ide/scripts/learner-core.mjs';

/** Says whether a file was written. Pins are not saved yet: a moved item stays where it is put only until the tab closes. */
export async function saveChange(save: Save, data: HomeData | null): Promise<boolean> {
  return 'mark' in save ? mark(save.mark, data) : false;
}

/** The page may show an old state, so the file decides: a pass is never marked, and only a mark is undone. */
async function mark({ dir, done }: { dir: string; done: boolean }, data: HomeData | null): Promise<boolean> {
  if (!data?.exercises.some((e) => e.dir === dir)) throw new Error('This exercise is not in the exercise home any more.');
  const { state } = readExercise(dir);
  if (done ? state === 'passed' || state === 'marked' : state !== 'marked') return false;
  await appendAttempt(dir, { event: done ? 'manual-complete' : 'reopened' });
  return true;
}
