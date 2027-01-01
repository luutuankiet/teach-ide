// Is an exercise found by the name an agent gave, and is a loose match never called that name?
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HomeData } from '../src/home/data.ts';
import { indexOf, search } from '../src/home/search.ts';
import { searchFixture } from './search-fixture.ts';

const data = searchFixture(12);
const exercise = (project: string, topic: string, name: string, title: string) =>
  ({ ...data.exercises[0], dir: `/work/${project}/teaching-exercises/${topic}/${name}`, topic, topicPath: `/work/${project}/teaching-exercises/${topic}`, name, title, summary: '', lesson: {} });
const own = [
  exercise('shop', 'read-the-types', '01-first-look', 'First look'),
  exercise('shop', 'read-the-types', '03-one-per-class', 'One per class'),
  exercise('shop', 'safe-retries', '02-same-key', 'Same key twice'),
  exercise('bank', 'safe-retries', '02-same-key', 'Same key twice'),
];
const index = indexOf({ ...data, exercises: [...data.exercises, ...own] } as HomeData);

for (const [what, query] of [
  ['title', 'One per class'], ['quoted title', '`One per class`'], ['folder name', '03-one-per-class'], ['folder name without its number', 'one-per-class'],
  ['number and title', '03 One per class'], ['set and folder', 'read-the-types/03-one-per-class'], ['pasted id', 'ex:read-the-types/03-one-per-class'],
  ['full path', '/work/shop/teaching-exercises/read-the-types/03-one-per-class'],
]) test(`${what}: the exercise is first, with its folder`, () => {
  const found = search(index, query);
  assert.deepEqual([found.hits[0].id, found.hits[0].folder, found.isNamed, found.noSuchName], [own[1].dir, 'read-the-types/03-one-per-class', true, null]);
});

test('the same name in two projects: both come first', () => {
  const found = search(index, 'safe-retries/02-same-key');
  assert.deepEqual(found.hits.slice(0, 2).map(({ id }) => id).sort(), [own[3].dir, own[2].dir]);
});

test('no exercise has the name: it says so, and no loose match is called the best', () => {
  for (const query of ['read-the-types/07-one-per-module', 'one-per-module', '04-one-per-class']) {
    const found = search(index, query);
    assert.deepEqual([found.isNamed, found.noSuchName], [false, query], query);
  }
  const loose = search(index, 'one class');
  assert.deepEqual([loose.isNamed, loose.noSuchName, loose.hits[0].title], [false, null, 'One per class']);
});
