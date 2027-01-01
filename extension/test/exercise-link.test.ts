// Does a link open the exercise it names, and nothing outside the learner's exercises?
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { exerciseOfLink } from '../src/exercise-link.ts';
import { findExercises } from '../src/exercises.ts';
import { parseDecodedExercise, parseExerciseLink, parseLink } from '../src/links.ts';
import { learnerFolder } from './learner-folder.ts';

const BASE = 'vscode://luutuankiet.teach-ide/open';
const learner = learnerFolder();
after(() => learner.end());
const shop = learner.project, root = path.dirname(shop), blog = path.join(root, 'blog');
const exercises = path.join(shop, 'teaching-exercises');
const first = path.join(exercises, 'loops', '01-count-up'), twin = path.join(blog, 'teaching-exercises', 'loops', '01-count-up');
const outside = path.join(root, 'elsewhere', '01-count-up'); // looks like an exercise, in no exercise folder
for (const copy of [twin, outside]) cpSync(first, copy, { recursive: true });
const linkTo = (dir: string, scheme = 'vscode') => `${scheme}://luutuankiet.teach-ide/exercise?path=${encodeURIComponent(dir)}`;

/** What a click opens, for a window with these folders. */
async function opened(dir: string, folders = [shop]) {
  const asked = parseExerciseLink(linkTo(dir), BASE);
  return asked && ((await exerciseOfLink(asked, folders, await findExercises(folders, true)))?.dir ?? null);
}

test('an exercise link opens its exercise, also before the list has it', async () => {
  assert.equal(await opened(first), first);
  assert.equal((await exerciseOfLink(first, [shop], []))?.dir, first);
});

test('an unknown exercise opens nothing', async () => {
  assert.equal(await opened(path.join(exercises, 'loops', '09-gone')), null);
  assert.equal(await opened(path.join(exercises, 'loops')), null, 'the folder of a set is no exercise');
});

test('a folder outside the exercise folders opens nothing, also through .. and a symlink', async () => {
  assert.equal(await opened(outside), null);
  assert.equal(await opened(`${exercises}/../../elsewhere/01-count-up`), null);
  const door = path.join(exercises, 'loops', '10-door'), set = path.join(exercises, 'door');
  symlinkSync(outside, door);
  symlinkSync(path.dirname(outside), set);
  for (const dir of [door, path.join(set, '01-count-up')]) {
    assert.equal(await opened(dir), null, dir);
    assert.equal(await exerciseOfLink(dir, [shop], []), null, dir);
  }
});

test('two exercises with the same name each open their own', async () => {
  for (const dir of [first, twin]) {
    assert.equal(await opened(dir, [shop, blog]), dir);
    assert.equal((await exerciseOfLink(dir, [shop, blog], []))?.dir, dir);
  }
});

test('both forms of the address give the folder, whatever is in its name', () => {
  const dir = '/w/a & b=c (1) 50%/01-x';
  for (const scheme of ['vscode', 'vscodium']) assert.equal(parseExerciseLink(linkTo(dir, scheme), BASE), dir);
  assert.equal(parseDecodedExercise(`path=${dir}`), dir);
  assert.equal(parseDecodedExercise('path=/w/../etc'), '/etc');
  for (const query of ['', 'path=w/x', 'path=/w\0', 'dir=/w']) assert.equal(parseDecodedExercise(query), null, query);
});

test('a file link is no exercise link, and the other way round', () => {
  assert.equal(parseExerciseLink(linkTo(first).replace('/exercise?', '/open?'), BASE), null);
  assert.equal(parseLink(linkTo(first), BASE), null);
  assert.equal(parseExerciseLink(linkTo(first).replace('luutuankiet', 'someone'), BASE), null);
});
