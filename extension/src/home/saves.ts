// The one place where the exercise home writes the learner's files: marks by hand and focus sessions, later map pins.
import { appendAttempt } from '../exercises';
import type { HomeData } from './data';
import * as focus from './focus-writer';
import type { FocusChange, Save } from './messages';
// @ts-ignore: plain JS shared with the plugin
import { readExercise } from '../../../plugin/skills/teach-ide/scripts/learner-core.mjs';

/** Says whether a file was written. Pins are not saved yet: a moved item stays where it is put only until the tab closes. */
export async function saveChange(save: Save, data: HomeData | null): Promise<boolean> {
  return 'mark' in save ? mark(save.mark, data) : false;
}

/**
 * Changes one focus session in the file itself, never the list the page has: that one leaves out sessions it cannot read.
 * Gives the session as saved, or null when the change was not to the session itself. Throws with the reason when nothing was saved.
 */
export async function saveFocus(change: FocusChange): Promise<focus.FocusSession | null> {
  switch (change.do) {
    case 'create': return focus.createSession(change, { active: change.active });
    case 'rename': return focus.renameSession(change.expect, change.title);
    case 'notes': return focus.setNotes(change.expect, change.notes);
    case 'add': return focus.addItems(change.expect, change.items);
    case 'remove': return focus.removeItems(change.expect, change.items);
    case 'order': return focus.setItems(change.expect, change.items);
    case 'finish': return focus.finishSession(change.expect);
    case 'reopen': return focus.reopenSession(change.expect);
    case 'activate': await focus.makeActive(change.expect); return null;
    case 'leave': await focus.leaveSession(change.expect); return null;
    case 'delete': await focus.deleteSession(change.expect); return null;
  }
}

/** The page may show an old state, so the file decides: a pass is never marked, and only a mark is undone. */
async function mark({ dir, done }: { dir: string; done: boolean }, data: HomeData | null): Promise<boolean> {
  if (!data?.exercises.some((e) => e.dir === dir)) throw new Error('This exercise is not in the exercise home any more.');
  const { state } = readExercise(dir);
  if (done ? state === 'passed' || state === 'marked' : state !== 'marked') return false;
  await appendAttempt(dir, { event: done ? 'manual-complete' : 'reopened' });
  return true;
}
