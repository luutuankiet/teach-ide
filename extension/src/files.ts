// What the Files view shows and which exercise it follows, and when the side bar opens by itself. No editor code here.
import path from 'node:path';
import type { Exercise } from './exercises.ts';
import { exerciseOf, inside } from './exercise-file.ts';
// @ts-ignore: plain JS shared with gh-md-editor
import { EX_SKIP } from './lib/exercise-scan.mjs';

export interface Entry { path: string; folder: boolean }

/** `.grade` holds the solution and the grading records. The other names are the ones the exercise list never looks into. */
export const isHidden = (name: string): boolean => name.toLowerCase() === '.grade' || EX_SKIP.has(name);
export const isShown = (file: string, dir: string) => inside(file, dir) && !path.relative(dir, file).split(path.sep).some(isHidden);

export const listing = (dir: string, found: { name: string; folder: boolean }[]): Entry[] => found
  .filter(({ name }) => !isHidden(name))
  .sort((a, b) => Number(b.folder) - Number(a.folder) || a.name.localeCompare(b.name, undefined, { numeric: true }))
  .map(({ name, folder }) => ({ path: path.join(dir, name), folder }));

/** Why a typed name cannot be used, or undefined. A new file may be typed with folders, as in the Explorer. */
export function nameProblem(name: string, taken: boolean, oneName = false): string | undefined {
  const parts = name.split(/[\\/]/);
  if (!name.trim()) return 'Type a name.';
  if (parts.some((part) => !part.trim() || part === '.' || part === '..') || (oneName && parts.length > 1)) return 'This is not a valid name.';
  const hidden = parts.find(isHidden);
  if (hidden) return `The Files view does not show ${hidden}. Choose another name.`;
  return taken ? `${name} already exists here.` : undefined;
}

/** The exercise of the file in front; else the one the window is open on; else the last one, while a file of it is still open. */
export function currentExercise(exercises: Exercise[], at: { front?: string; open: string[]; folders: string[]; last?: string }): Exercise | undefined {
  return (at.front && exerciseOf(at.front, exercises))
    || exercises.find((e) => at.folders.includes(e.dir))
    || exercises.find((e) => e.dir === at.last && at.open.some((file) => inside(file, e.dir)));
}

/** For a file that was not opened from the exercise list. Explorer and Search open a click as a preview tab, so a preview never counts. */
export const opensPanel = (tab: { isActive: boolean; isPreview: boolean }, previewsOn: boolean, shownBefore: boolean) => previewsOn && tab.isActive && !tab.isPreview && !shownBefore;
