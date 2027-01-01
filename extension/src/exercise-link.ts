// The exercise a link names. The folder is untrusted: it must be one the learner's own list has.
import { promises as fs } from 'node:fs';
import { readExercise, type Exercise } from './exercises.ts';
// @ts-ignore plain JavaScript, shared with the plugin
import { allExercises } from '../../plugin/skills/teach-ide/scripts/learner-core.mjs';

/** `listed` is the list of this window. Exercises of other projects count too, as `teach` prints them. */
export async function exerciseOfLink(dir: string, folders: string[], listed: Exercise[]): Promise<Exercise | null> {
  const real = await fs.realpath(dir).catch(() => null);
  if (!real) return null;
  const here = listed.find((e) => e.dir === dir || e.dir === real);
  if (here) return here;
  const all: { dir: string }[] = allExercises(folders, { save: false });
  return all.some((e) => e.dir === real) ? readExercise(real) : null;
}
