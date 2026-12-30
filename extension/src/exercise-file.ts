// Which exercise a file belongs to, and what its check button says. No editor code here.
import path from 'node:path';
import type { Exercise } from './exercises.ts';

export type ButtonState = 'ready' | 'checking' | 'again';

export const inside = (file: string, dir: string) => file.startsWith(dir + path.sep);
export const exerciseOf = (file: string, exercises: Exercise[]) => exercises.find((e) => inside(file, e.dir));
export const buttonState = (exercise: Pick<Exercise, 'missed'>, checking: boolean): ButtonState => (checking ? 'checking' : exercise.missed ? 'again' : 'ready');
