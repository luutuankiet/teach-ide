import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Exercise } from '../src/exercises.ts';
import { currentExercise, isShown, listing, nameProblem, opensPanel } from '../src/files.ts';

const [one, two] = ['/x/one', '/x/two'].map((dir) => ({ dir }) as Exercise);
const none = { open: [], folders: [] };

test('folders first, then names in number order, without the private ones', () => {
  const found = ['b.py', 'a10', 'a2', '.grade', 'node_modules', '.env', 'README.md'].map((name) => ({ name, folder: /^a|grade|modules/.test(name) }));
  assert.deepEqual(listing('/x', found).map((e) => e.path), ['/x/a2', '/x/a10', '/x/.env', '/x/b.py', '/x/README.md']);
  assert.ok(isShown('/x/one/lib/a.py', '/x/one'));
  for (const file of ['/x/one/.grade/solution.py', '/x/one/lib/__pycache__/a.pyc', '/x/one', '/x/other']) assert.ok(!isShown(file, '/x/one'), file);
});
test('names that are refused', () => {
  for (const name of ['', ' ', '../a', 'a//b', '/a', 'a/', '.grade/solution.py', 'dist']) assert.ok(nameProblem(name, false), name);
  assert.ok(nameProblem('a', true));
  assert.ok(nameProblem('a/b', false, true));
  assert.equal(nameProblem('lib/a.py', false), undefined);
});
test('the current exercise: file in front, then the folder of the window, then the last one while it is open', () => {
  assert.equal(currentExercise([one, two], { ...none, front: '/x/two/ex.py', folders: ['/x/one'] }), two);
  assert.equal(currentExercise([one, two], { ...none, front: '/y/a.py', folders: ['/x/one'], last: '/x/two' }), one);
  assert.equal(currentExercise([one, two], { ...none, open: ['/x/two/ex.py'], last: '/x/two' }), two);
  assert.equal(currentExercise([one, two], { ...none, last: '/x/two' }), undefined);
});
test('the side bar opens for a kept tab in front, once', () => {
  const kept = { isActive: true, isPreview: false };
  assert.ok(opensPanel(kept, true, false));
  assert.ok(!opensPanel(kept, true, true));
  assert.ok(!opensPanel(kept, false, false));
  assert.ok(!opensPanel({ ...kept, isPreview: true }, true, false));
  assert.ok(!opensPanel({ ...kept, isActive: false }, true, false));
});
