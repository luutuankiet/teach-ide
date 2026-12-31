// The exercise list without a page: filters, topics, weeks, and marks by hand in the learner's files.
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { build } from 'esbuild';
import type { HomeData } from '../src/home/data.ts';
import { readMessage } from '../src/home/messages.ts';
import { filterTopics, isOpen, readListView, topicsOf, weeksOf } from '../webview/home/exercises/list.ts';
import { homeFixture } from './home-fixture.ts';
import { learnerFolder } from './learner-folder.ts';
// @ts-ignore: plain JS shared with the plugin
import { homeData } from '../../plugin/skills/teach-ide/scripts/home-data.mjs';

test('a view from another version keeps the fields that are right', () => {
  assert.deepEqual(readListView({ text: 7, state: 'gone', level: 'core', folded: ['/a', 3], scroll: -1 }),
    { text: '', state: 'all', level: 'core', groups: { '/a': false }, days: false, scroll: 0 });
  assert.deepEqual(readListView({ groups: { '/a': true, '/b': 'no' }, folded: ['/a'] }).groups, { '/a': true });
  for (const groups of [null, [], 'x']) assert.deepEqual(readListView({ groups }).groups, {});
});

test('a long list starts closed, a short one or a single topic open, and a choice holds', () => {
  const long = topicsOf(homeFixture(60)), short = topicsOf(homeFixture(30)), [{ path: first }, { path: second }] = long;
  assert.ok(short.length > 1 && short.every(({ path }) => isOpen({}, short, path)));
  assert.ok(long.every(({ path }) => !isOpen({}, long, path)));
  assert.ok(isOpen({}, [{ ...long[0], total: 500 }], first));
  assert.deepEqual([isOpen({ [first]: true }, long, first), isOpen({ [first]: true }, long, second), isOpen({ [first]: false }, short, first)], [true, false, false]);
});

test('filters keep the counts of the whole topic, and equal names show their folder', () => {
  const data = homeFixture(60);
  const [first] = data.exercises;
  data.exercises.push({ ...first, dir: '/other/x', topicPath: '/other', coreState: 'marked' });
  const topics = topicsOf(data);
  assert.equal(topics.filter(({ place }) => place).length, 2);
  const passed = filterTopics(topics, { text: '', state: 'passed', level: '' });
  assert.ok(passed.every((t) => t.rows.length === t.passed && t.total >= t.passed));
  assert.equal(filterTopics(topics, { text: 'EXERCISE  7', state: 'all', level: '' }).flatMap((t) => t.rows).filter((e) => e.title === 'Exercise 7').length, 1);
  assert.deepEqual(filterTopics(topics, { text: '', state: 'todo', level: 'none' }), []);
});

test('weeks start on Monday and end today', () => {
  const weeks = weeksOf([{ d: '2026-12-28', tries: 3, passes: 1 }], 26, new Date(2026, 11, 30));
  assert.deepEqual([weeks.length, weeks[0].length, weeks[25].length, weeks[25][0].tries, weeks[25][2].d], [26, 7, 3, 3, '2026-12-30']);
});

test('the check on marks', () => {
  const message = (mark: unknown, more = {}) => readMessage({ type: 'save', save: { mark, ...more } });
  assert.ok(message({ dir: '/x', done: true }));
  for (const mark of [null, {}, { dir: '', done: true }, { dir: '/x', done: 1 }, { dir: '/x', done: true, state: 'passed' }]) assert.equal(message(mark), null);
  assert.equal(message({ dir: '/x', done: true }, { pins: {} }), null);
});

test('a mark is recorded as marked, never as passed, and can be undone', async () => {
  const bundle = await build({ entryPoints: [path.join(import.meta.dirname, '../src/home/saves.ts')], bundle: true, format: 'esm', platform: 'node', write: false });
  const { saveChange } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
  const learner = learnerFolder();
  try {
    const read = (): HomeData => homeData([learner.project]) as any;
    assert.equal(read().exercises.length, 4, 'only the invented learner');
    const row = (name: string) => read().exercises.find((e) => e.name === name)!;
    const mark = (name: string, done: boolean) => saveChange({ mark: { dir: row(name).dir, done } }, read());
    for (const [name, before] of [['03-nested', 'made'], ['02-early-stop', 'trying']]) {
      const { tries } = row(name);
      assert.equal(await mark(name, true), true);
      assert.deepEqual([row(name).coreState, row(name).tries], ['marked', tries]);
      assert.equal(await mark(name, true), false, 'once is enough');
      assert.equal(await mark(name, false), true);
      assert.deepEqual([row(name).coreState, row(name).tries], [before, tries]);
    }
    assert.equal(await mark('01-count-up', true), false);
    assert.equal(await mark('01-count-up', false), false);
    assert.equal(row('01-count-up').coreState, 'passed');
    await assert.rejects(saveChange({ mark: { dir: '/not/listed', done: true } }, read()), /not in the exercise home/);
  } finally { learner.end(); }
});
