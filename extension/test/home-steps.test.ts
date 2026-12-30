// What the Roadmaps and Skills pages work out from the data, without a page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HomeExercise } from '../src/home/data.ts';
import type { Roadmap, RoadmapNode } from '../src/lib/web/src/lib/roadmap.ts';
import { layoutRoadmap } from '../src/lib/web/src/lib/roadmap-graph.ts';
import { exercisesOf, progressOf, promptFor, stepsOf, treeOf, type Branch } from '../webview/home/roadmaps/steps.ts';
import { bigRoadmap } from './big-roadmap.ts';
// @ts-ignore: plain JS shared with the plugin
import { exercisesFor } from '../../plugin/skills/teach-ide/scripts/learner-core.mjs';

const node = (id: string, more: object = {}) => ({ id, title: id, kind: 'topic', order: 0, ...more }) as RoadmapNode;
const roadmap = (...nodes: RoadmapNode[]) => ({ id: 'r', title: 'R', version: 1, nodes }) as Roadmap;
const ids = (tree: Branch[]): string[] => tree.flatMap(({ step, children }) => [step.id, ...ids(children)]);

test('the exercises of a step are those the plugin counts', () => {
  const lessons = [{ nodes: ['a'] }, { nodes: 'a' }, { skills: ['x.y'] }, { skills: 'x.y', nodes: ['b'] }, { nodes: ['b'], skills: ['z'] }, {}];
  const steps = [node('a'), node('b', { aliases: ['x.y'] }), node('c', { aliases: [] }), node('x.y')];
  for (const step of steps) {
    const theirs = exercisesFor(step, lessons.map((card, n) => ({ card, n }))).map(({ n }: { n: number }) => n);
    const ours = exercisesOf(step, lessons.map((lesson, n) => ({ lesson, dir: String(n) }) as unknown as HomeExercise)).map(({ dir }) => Number(dir));
    assert.deepEqual(ours, theirs, step.id);
  }
});

test('every step is in the tree once, also with a missing parent or parents in a circle', () => {
  const steps = stepsOf(roadmap(node('a', { order: 2 }), node('b', { parent: 'a' }), node('lost', { parent: 'gone' }), node('x', { parent: 'y' }), node('y', { parent: 'x' }), node('z', { parent: 'x' })));
  assert.deepEqual(ids(treeOf(steps)).sort(), ['a', 'b', 'lost', 'x', 'y', 'z']);
  assert.deepEqual(ids(treeOf(stepsOf(roadmap(node('late', { order: 5 }), node('early', { order: 1 }))))), ['early', 'late']);
});

test('progress leaves out milestones with steps, and skipped steps; an unknown state is new', () => {
  const steps = stepsOf(roadmap(node('a', { kind: 'milestone' }), node('b', { parent: 'a', state: 'passed' }), node('b1', { parent: 'b' }), node('c', { parent: 'a', state: 'claimed' }), node('d', { state: 'skip' }), node('e', { state: 'odd' })));
  assert.equal(steps.at(-1)!.state, 'new');
  assert.deepEqual(progressOf(steps), { done: 1, all: 4 });
});

test('the prompt names the id that makes the exercise count', () => {
  const step = node('skills.x', { title: 'Unit tests', aliases: ['se.testing'], blurb: 'Small checks.' });
  assert.match(promptFor(step, null), /teach brief --node se\.testing`[^]*Put "se\.testing" in `skills`/);
  assert.match(promptFor(step, roadmap(step)), /roadmap "R"[^]*Small checks[^]*Put "skills\.x" in `nodes`/);
});

test('the graph has a box for every step, and no two boxes overlap', () => {
  const { boxes, edges, width, height } = layoutRoadmap(bigRoadmap());
  assert.equal(boxes.length, 150);
  for (const [n, a] of boxes.entries()) {
    assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= width && a.y + a.h <= height, a.id);
    for (const b of boxes.slice(n + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.id} ${b.id}`);
  }
  assert.ok(edges.some(({ kind }) => kind === 'prereq'));
});
