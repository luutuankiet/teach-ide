// The rules of the Focus page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bundled } from './bundled.ts';
import { homeFixture } from './home-fixture.ts';

const { leftOut, moved, moveOn, nextOf, passedOf, readDrafts } = await bundled('webview/home/focus/sessions.ts');
const base: any = { id: 's', updatedAt: '1', notesAt: 'a', notes: 'old', items: [], title: 'T' };

test('next is the first one here left to do; a mark by hand is no pass, and not left either', () => {
  const item = (id: string, coreState?: string): any => ({ id, exercise: coreState ? { coreState } : null });
  const items = [item('a', 'passed'), item('b'), item('c', 'marked'), item('d', 'made')];
  assert.deepEqual([passedOf(items), nextOf(items)?.id, nextOf(items.slice(0, 2))], [1, 'd', null]);
});

test('an item moves by one and stays at the ends', () => {
  assert.deepEqual([moved(['a', 'b', 'c'], 'a', 1), moved(['a', 'b'], 'a', -1), moved(['a', 'b'], 'x', 1)], [['b', 'a', 'c'], ['a', 'b'], ['a', 'b']]);
});

test('only our own save moves the base on', () => {
  const saved = { ...base, updatedAt: '2', notesAt: 'b', notes: 'theirs' };
  assert.deepEqual(moveOn(base, base, saved, false), { ...saved, notes: 'old', notesAt: 'a' });
  assert.deepEqual(moveOn(base, base, saved, true), saved);
  const other = { ...base, updatedAt: '0' };
  assert.equal(moveOn(other, base, saved, true), other);
});

test('left out sessions are said, and bad drafts are dropped alone', () => {
  const problem = (code: string): any => ({ file: '/x/map/focus.json', code });
  assert.equal(leftOut(homeFixture(1)), '');
  assert.match(leftOut(homeFixture(1, { problems: [problem('bad-session'), problem('bad-session')] })), /^2 sessions cannot be read/);
  assert.match(leftOut(homeFixture(1, { problems: [problem('broken')] })), /nothing can be saved/);
  const draft = { base, text: 'x', problem: '' };
  assert.deepEqual([readDrafts({ a: draft, b: { text: 'x' }, c: null }), readDrafts('x')], [{ a: draft }, {}]);
});
