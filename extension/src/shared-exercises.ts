// Which exercises the list shows: those in the open folders, and those in the shared folder made for them.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { exerciseDirs, readExercises, type Exercise } from './exercises.ts';
// @ts-ignore: plain JS shared with the plugin
import { SET, homeFolder, ignoredFolders, madeFor, readSettings, realish, repoOf, under } from '../../plugin/skills/teach-ide/scripts/exercise-place.mjs';

const real = (dir: string): Promise<string> => fs.realpath(dir).catch(() => realish(dir));
const projects = new Map<string, Promise<string>>();

/** The main checkout of an open folder. Kept, as it takes three git commands, until a fresh search. */
function projectOf(folder: string, fresh: boolean): Promise<string> {
  if (fresh || !projects.has(folder)) projects.set(folder, repoOf(folder).then((repo: { root: string }) => repo.root));
  return projects.get(folder)!;
}

const isExercise = (folder: string) => path.basename(path.resolve(folder, '../..')) === SET;

/** An open exercise lists what its project lists: the folders the learner came from, or else the project it names. */
export async function listExercises(openFolders: string[], fresh = false, cameFrom?: string[]): Promise<Exercise[]> {
  const { settings } = readSettings();
  const home: string | null = homeFolder(settings);
  const ignored: string[] = ignoredFolders(settings);
  const single = openFolders.filter(isExercise);
  const folders = single.length === 0 ? openFolders : [...new Set([...openFolders, ...cameFrom ?? []].flatMap((folder) => {
    if (!isExercise(folder)) return folder;
    return cameFrom && single.includes(folder) ? [] : (madeFor(folder, home) as string | null) ?? [];
  }))];
  const open = await Promise.all(folders.map(real));
  const showAll = !!home && (open.length === 0 || open.some((folder) => under(folder, home) || under(home, folder)));
  const [own, shared, mains] = await Promise.all([
    exerciseDirs(folders, fresh),
    home ? exerciseDirs([home], fresh, true) : [],
    home && !showAll ? Promise.all(open.map((folder) => projectOf(folder, fresh))) : [],
  ]);
  const wanted = [...open, ...mains];
  const madeForOpen = (dir: string) => {
    const project: string | null = madeFor(dir, home);
    return !!project && wanted.some((folder) => under(realish(project), folder));
  };

  const shown = new Map<string, string>(); // real path to the path shown; the open folder's own path wins
  const add = async (dir: string, isWanted: () => boolean) => {
    const at = await real(dir);
    if (shown.has(at) || ignored.some((folder) => under(dir, folder) || under(at, folder)) || !isWanted()) return;
    shown.set(at, dir);
  };
  for (const dir of own) await add(dir, () => true);
  for (const dir of shared) await add(dir, () => showAll || madeForOpen(dir));
  for (const dir of single) await add(dir, () => true);
  return readExercises([...shown.values()]);
}
