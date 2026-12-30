// The checks on what the page of the exercise home sends.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { readMessage, readView } from '../src/home/messages.ts';
import { homeFixture } from './home-fixture.ts';

const view = { page: 'map', pages: { map: { opened: ['a'] } } };
const pin = { parent: 'a', dx: 1, dy: -2 };

test('every message of the page is accepted as it is', () => {
  for (const message of [{ type: 'ready' }, { type: 'refresh' }, { type: 'firstExercise' }, { type: 'view', view },
    { type: 'exercise', action: 'reveal', dir: '/x' }, { type: 'save', save: { pins: { b: pin } } }]) assert.deepEqual(readMessage(message), message);
});

test('unknown and malformed messages are refused', () => {
  for (const message of [null, undefined, 'ready', 7, [], {}, { ready: true }, { type: 'toString' }, { type: 'ready', more: 1 },
    { type: 'view' }, { type: 'view', view: { page: 'none', pages: {} } }, { type: 'view', view: { page: 'map', pages: { none: {} } } }, { type: 'view', view: { page: 'map', pages: { map: [] } } },
    { type: 'exercise', action: 'delete', dir: '/x' }, { type: 'exercise', action: 'open' }, { type: 'exercise', action: 'open', dir: '' }, { type: 'exercise', action: 'open', dir: ['/x'] },
    { type: 'exercise', action: 'open', dir: '/x', command: 'other' }, { type: 'save', save: {} }, { type: 'save', save: { pins: { b: { ...pin, dx: NaN } } } }, { type: 'save', save: { pins: { b: { ...pin, z: 1 } } } },
  ]) assert.equal(readMessage(message), null, JSON.stringify(message));
});

test('a view that is far too big is refused', () => {
  assert.ok(readView(view));
  assert.equal(readView({ page: 'map', pages: { map: { text: 'x'.repeat(200_001) } } }), null);
});

test('the fixture has the fields of the real data', async () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'home-data-'));
  const before = process.env.GH_MD_EDITOR_HOME;
  process.env.GH_MD_EDITOR_HOME = folder;
  try {
    // @ts-ignore: plain JS shared with the plugin
    const { homeData } = await import('../../plugin/skills/teach-ide/scripts/home-data.mjs');
    const real = homeData([]);
    for (const key of Object.keys(homeFixture(0))) assert.ok(key in real, key);
  } finally {
    if (before === undefined) delete process.env.GH_MD_EDITOR_HOME; else process.env.GH_MD_EDITOR_HOME = before;
    rmSync(folder, { recursive: true });
  }
});

test('a change to a focus session is checked field by field', () => {
  const expect = { id: 's1', updatedAt: '2026-11-02T12:00:00.000Z', notesAt: null }, items = ['ex:loops/01-a'];
  const read = (focus: object) => readMessage({ type: 'save', save: { focus: { ask: 1, ...focus } } });
  for (const one of [{ do: 'create', title: '', items, active: true }, { do: 'rename', expect, title: 'x'.repeat(300) }, { do: 'notes', expect, notes: 'x'.repeat(20_000) },
    { do: 'add', expect, items }, { do: 'order', expect, items: [] }, { do: 'delete', expect }]) assert.ok(read(one), one.do);
  for (const one of [{ do: 'erase', expect }, { do: 'delete' }, { do: 'delete', expect, more: 1 }, { do: 'delete', expect: { ...expect, title: 'x' } }, { do: 'finish', expect, ask: 1.5 },
    { do: 'rename', expect, title: '  ' }, { do: 'rename', expect, title: 'x'.repeat(301) }, { do: 'notes', expect, notes: 'x'.repeat(20_001) }, { do: 'add', expect, items: ['/etc'] }, { do: 'create', title: '', items }]) assert.equal(read(one), null, JSON.stringify(one).slice(0, 80));
});
