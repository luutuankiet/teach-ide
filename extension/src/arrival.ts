// The note that survives a window reload: which exercise the next window should open, and where the learner came from.

/** Where Back goes. `uri` is null for a window with no folder open. */
export interface Origin { uri: string | null; folders: string[] }
export interface Arrival { folder: string; from?: Origin; at: number }

const MAX_AGE = 2 * 60_000; // a slow remote connection fits in; a window opened by hand later does not

/** `mine`: the note is for this window. `over`: it can be thrown away. */
export function readArrival(note: Arrival | undefined, folder: string | undefined, now = Date.now()): { mine: boolean; over: boolean } {
  if (!note) return { mine: false, over: false };
  const age = now - note.at;
  const fresh = age >= 0 && age <= MAX_AGE;
  const mine = fresh && !!folder && note.folder === folder;
  return { mine, over: mine || !fresh };
}
