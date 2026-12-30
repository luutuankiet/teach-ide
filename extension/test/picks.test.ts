// What does a click on the map pick or take out?
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';

// picks.ts imports files without their extension, as the web does, so node cannot load it as it is.
const bundle = await build({ entryPoints: [path.join(import.meta.dirname, '../webview/home/map/picks.ts')], bundle: true, format: 'esm', write: false });
const { extendPick, pickedLine, pickedOf, pickEntry, togglePick }: typeof import('../webview/home/map/picks') =
  await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

const BRANCH = ['ex:a/1', 'ex:a/2', 'ex:a/3'];
const state = (picked: string[], finished: string[] = []) => ({ picked: new Set(picked), finished: new Set(finished) });

test('a branch picks what is left to do and names the finished ones it left out', () => {
  assert.deepEqual(togglePick(state(['ex:a/1'], ['ex:a/3']), 'a', 'A', BRANCH), { add: ['ex:a/2'], remove: [], left: ['ex:a/3'] });
});
test('a branch counts as picked without its finished exercises, and a second click takes it out', () => {
  const all = state(['ex:a/1', 'ex:a/2'], ['ex:a/3']);
  assert.equal(pickedOf(all, BRANCH), 'all');
  assert.deepEqual(togglePick(all, 'a', 'A', BRANCH).remove, ['ex:a/1', 'ex:a/2']);
  assert.equal(pickEntry(all, 'a', 'A', BRANCH).label, 'Take out of picked (2)');
  assert.equal(pickedLine(all, BRANCH), '2 of 2 picked');
});
test('one exercise can be picked even when it is finished', () => {
  assert.deepEqual(togglePick(state([], ['ex:a/3']), 'ex:a/3', '3', null).add, ['ex:a/3']);
});
test('Shift only adds: the range when there is one, else the one exercise', () => {
  assert.deepEqual(extendPick(state(['ex:a/1']), 'ex:a/3', '3', null, BRANCH).add, ['ex:a/2', 'ex:a/3']);
  assert.deepEqual(extendPick(state(['ex:a/1']), 'ex:a/1', '1', null, null), { add: [], remove: [], left: [] });
});
test('an empty branch says why nothing was picked', () => {
  assert.equal(togglePick(state([]), 'a', 'A', []).said, 'No exercises in "A".');
  assert.equal(togglePick(state([]), 'a', 'A', [], 2).said, 'Filter on: 2 exercises here are hidden.');
});
