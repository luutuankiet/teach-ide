// What the map page shows on top of the graph: moves not saved yet, the focus session, where the reader is.
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { build } from 'esbuild';
import { homeFixture } from './home-fixture.ts';

type Marks = typeof import('../webview/home/map/marks.ts');
type Rule = typeof import('../src/lib/web/src/lib/map-practice.ts');
type Graph = typeof import('../src/lib/web/src/lib/learning-graph.ts');
const bundle = await build({
  stdin: { contents: `export * from './webview/home/map/marks'; export * from './src/lib/web/src/lib/map-practice'; export { buildLearningGraph } from './src/lib/web/src/lib/learning-graph';`, resolveDir: path.join(import.meta.dirname, '..') },
  bundle: true, format: 'esm', platform: 'node', write: false,
});
const { movesBetween, withMoves, unsaved, withoutRefused, sessionMarks, hereOf, practiceOf, practiceLine, buildLearningGraph }: Marks & Rule & Graph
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

type Days = Record<string, [number, number]>;
const TODAY = '2026-03-31';
const practised = (days: Record<string, Days>, count = 20) =>
  practiceOf(buildLearningGraph(homeFixture(count)), Object.entries(days).map(([id, byDay]) => ({ id, byDay })), true, TODAY);

test('practice counts for the exercise and all above it, each exercise once', () => {
  const sums = practised({ 'ex:topic-0/exercise-0': { '2026-03-31': [2, 1] }, 'ex:topic-0/exercise-10': { '2026-03-30': [1, 0] }, 'ex:gone/gone': { '2026-03-30': [9, 9] } });
  const { value, tries, passes, last } = sums.get('skills.topic-0')!;
  assert.deepEqual({ value, tries, passes, last }, { value: 5, tries: 3, passes: 1, last: '2026-03-31' }); // a pass counts as two tries more
  assert.equal(sums.get('skills.python')!.value, 5);
  assert.equal(sums.has('skills.topic-1'), false);
});

test('older practice counts less, and nothing older than 12 weeks counts', () => {
  const valueOn = (day: string) => practised({ 'ex:topic-0/exercise-0': { [day]: [4, 0] } }).get('ex:topic-0/exercise-0')?.value;
  // 13, 14, 41, 42, 83 and 84 days ago
  assert.deepEqual(['2026-03-18', '2026-03-17', '2026-02-18', '2026-02-17', '2026-01-07', '2026-01-06'].map(valueOn), [4, 2, 2, 1, 1, undefined]);
  const both = practised({ 'ex:topic-0/exercise-0': { '2025-12-01': [5, 5], '2026-03-31': [1, 0] } }).get('ex:topic-0/exercise-0')!;
  assert.deepEqual([both.tries, both.passes], [1, 0]);
});

test('the strength goes from 1 to 4 against the busiest item of the same kind', () => {
  const stepsOf = (tries: number[]) => {
    const sums = practised(Object.fromEntries(tries.map((n, at) => [`ex:topic-${at}/exercise-${at}`, { [TODAY]: [n, 0] as [number, number] }])));
    return tries.map((_, at) => sums.get(`ex:topic-${at}/exercise-${at}`)!.step);
  };
  assert.deepEqual(stepsOf([64, 36, 16, 4]), [4, 3, 2, 1]);
  assert.deepEqual(stepsOf([1]), [2]); // one try after a quiet time is not "Most"
});

test('the words for practice', () => {
  assert.equal(practiceLine({ value: 3, tries: 1, passes: 1, last: '2026-03-31', step: 1 }), '1 try, 1 passed, last on 31 Mar 2026');
});
