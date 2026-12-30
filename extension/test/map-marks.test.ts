// What the map page shows on top of the graph: moves not saved yet, the focus session, where the reader is.
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { build } from 'esbuild';
import { homeFixture } from './home-fixture.ts';

type Marks = typeof import('../webview/home/map/marks.ts');
type Graph = typeof import('../src/lib/web/src/lib/learning-graph.ts');
const bundle = await build({
  stdin: { contents: `export * from './webview/home/map/marks'; export { buildLearningGraph } from './src/lib/web/src/lib/learning-graph';`, resolveDir: path.join(import.meta.dirname, '..') },
  bundle: true, format: 'esm', platform: 'node', write: false,
});
const { movesBetween, withMoves, unsaved, withoutRefused, sessionMarks, hereOf, buildLearningGraph }: Marks & Graph
  = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

const at = (dx: number, parent = 'r') => ({ parent, dx, dy: 0 });

test('a move names only the items that changed, and null for one put back', () => {
  assert.deepEqual(movesBetween({ a: at(1), b: at(2), c: at(3) }, { a: at(1), b: at(9), d: at(4) }), { b: at(9), c: null, d: at(4) });
  assert.deepEqual(movesBetween({ a: at(1) }, { a: at(1, 'other') }), { a: at(1, 'other') });
  assert.deepEqual(movesBetween({ a: at(1) }, { a: at(1) }), {});
});

test('moves lie on top of the saved pins until the file has them', () => {
  const saved = { a: at(1), b: at(2) }, moves = { a: at(5), b: null };
  assert.deepEqual(withMoves(saved, moves), { a: at(5) });
  assert.deepEqual(unsaved(saved, moves), moves);
  assert.deepEqual(unsaved({ a: at(5), b: at(2) }, moves), { b: null });
  assert.deepEqual(unsaved({ a: at(5) }, moves), {});
});

test('a refused save is undone, but a later move of the same item stays', () => {
  assert.deepEqual(withoutRefused({ a: at(1), b: null, c: at(3) }, { a: at(1), b: null }), { c: at(3) });
  assert.deepEqual(withoutRefused({ a: at(7) }, { a: at(1) }), { a: at(7) });
});

test('the active focus session marks its exercises and the branches around them', () => {
  const data = homeFixture(20), graph = buildLearningGraph(data);
  const focus = (items: unknown, active: string | null = 's') => ({ version: 1, sessions: { s: { items } }, active }) as unknown as typeof data.focus;
  // exercise-0 is done, exercise-10 and exercise-1 are not.
  const marks = sessionMarks(graph, focus(['ex:topic-0/exercise-0', 'ex:topic-0/exercise-10', 'ex:topic-1/exercise-1', 'ex:topic-1/gone']))!;
  assert.deepEqual([...marks.flags], [['ex:topic-0/exercise-0', 'cleared'], ['ex:topic-0/exercise-10', 'left'], ['ex:topic-1/exercise-1', 'left']]);
  assert.equal(marks.next, 'ex:topic-0/exercise-10');
  assert.deepEqual(marks.inside.get('skills.topic-0'), { total: 2, cleared: 1 });
  assert.deepEqual(marks.inside.get('skills.python'), { total: 2, cleared: 1 });
  assert.equal(sessionMarks(graph, focus(['ex:topic-0/exercise-0'], null)), null);
  assert.equal(sessionMarks(graph, focus(['ex:topic-0/gone'])), null);
});

test('the reader is at the exercise with the latest try', () => {
  const data = homeFixture(5), graph = buildLearningGraph(data);
  assert.equal(hereOf(graph, data.exercises), null);
  Object.assign(data.exercises[1], { last: '2026-01-02T00:00:00Z' });
  Object.assign(data.exercises[3], { last: '2026-01-03T00:00:00Z' });
  assert.equal(hereOf(graph, data.exercises), 'ex:topic-3/exercise-3');
});
