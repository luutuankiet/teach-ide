import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, test } from 'node:test';
import * as focus from '../src/home/focus-writer.ts';
import { MapWriteError, type MapWriteReason } from '../src/home/map-lock.ts';
import { changeMap } from '../src/home/map-writer.ts';

let folder = '';
const at = (name: string) => path.join(folder, name);
const read = async (name: string) => JSON.parse(await fs.readFile(at(name), 'utf8'));
const write = (name: string, value: unknown) => fs.writeFile(at(name), typeof value === 'string' ? value : JSON.stringify(value));
const fails = (reason: MapWriteReason, words: RegExp) => (e: unknown) => e instanceof MapWriteError && e.reason === reason && words.test(e.message);
const items = ['ex:loops/01-for', 'ex:loops/02-while'];

beforeEach(async () => {
  delete process.env.GH_MD_EDITOR_HOME;
  process.env.XDG_CONFIG_HOME = await fs.mkdtemp(path.join(os.tmpdir(), 'teach-ide-map-'));
  folder = path.join(process.env.XDG_CONFIG_HOME, 'gh-md-editor', 'map');
  await fs.mkdir(folder, { recursive: true });
});

test('pins and settings change by key, and unknown fields stay', async () => {
  await write('state.json', { version: 1, later: 1, pins: { a: { parent: 'r', dx: 1, dy: 1, colour: 'red' }, b: { parent: 'r', dx: 2, dy: 2 } }, settings: { hold: 3, newer: 'x' }, overrides: { version: 1, remove: [], main: { a: 'r' } } });
  await changeMap({ pins: { a: { parent: 'r', dx: 9, dy: 9 }, b: null }, settings: { hold: null, showGuesses: false } });
  assert.deepEqual(await read('state.json'), { version: 1, later: 1, pins: { a: { parent: 'r', dx: 9, dy: 9, colour: 'red' } }, settings: { newer: 'x', showGuesses: false }, overrides: { version: 1, remove: [], main: { a: 'r' } } });
  assert.deepEqual(await fs.readdir(folder), ['state.json']);
});

test('a map change that is not valid writes nothing', async () => {
  await assert.rejects(changeMap({ pins: { a: { parent: 'r', dx: NaN, dy: 0 } } }), fails('refused', /bad pin/));
  await assert.rejects(changeMap({ settings: { colour: 1 } as object }), fails('refused', /not a map setting/));
  assert.deepEqual(await fs.readdir(folder), []);
});

test('a broken file is reported and stays as it is', async () => {
  for (const text of ['{ "version": 1, ', '[]', '{"version":2}']) {
    await write('state.json', text);
    await write('focus.json', text);
    await assert.rejects(changeMap({ settings: { hold: 1 } }), fails('broken', /state\.json/));
    await assert.rejects(focus.createSession({ items }), fails('broken', /focus\.json/));
    assert.equal(await fs.readFile(at('state.json'), 'utf8'), text);
    assert.equal(await fs.readFile(at('focus.json'), 'utf8'), text);
  }
});

test('a session goes through its whole life', async () => {
  let s = await focus.createSession({ title: ' Loops ', items: [...items, items[0]] });
  assert.deepEqual([s.title, s.items, (await read('focus.json')).active], ['Loops', items, null]);
  await focus.makeActive(s);
  s = await focus.renameSession(s, 'Loops again');
  s = await focus.setItems(s, [...items].reverse());
  s = await focus.addItems(s, ['ex:loops/03-nested', items[0]]);
  s = await focus.removeItems(s, [items[1]]);
  assert.deepEqual(s.items, [items[0], 'ex:loops/03-nested']);
  const before = s.updatedAt;
  s = await focus.setNotes(s, 'ask about range');
  assert.equal(s.updatedAt, before);
  s = await focus.finishSession(s);
  assert.equal((await read('focus.json')).active, null);
  await assert.rejects(focus.makeActive(s), fails('refused', /Reopen it first/));
  s = await focus.reopenSession(s);
  assert.deepEqual(await read('focus.json'), { version: 1, sessions: { [s.id]: s }, active: s.id });
  await focus.leaveSession(s);
  await focus.deleteSession(s);
  assert.deepEqual(await read('focus.json'), { version: 1, sessions: {}, active: null });
});

test('a stale change is refused and writes nothing', async () => {
  const first = await focus.createSession({ items });
  const second = await focus.setNotes(await focus.renameSession(first, 'New name'), 'new notes');
  const text = await fs.readFile(at('focus.json'), 'utf8');
  const changes = [focus.renameSession, focus.setNotes].map((f) => () => f(first, 'old'));
  for (const change of [...changes, () => focus.setItems(first, []), () => focus.makeActive(first), () => focus.finishSession(first), () => focus.reopenSession(first), () => focus.deleteSession(first)]) {
    await assert.rejects(change(), fails('stale', /changed somewhere else.*Nothing was saved/));
  }
  await assert.rejects(focus.setNotes({ ...second, notesAt: null }, 'old'), fails('stale', /notes/));
  assert.equal(await fs.readFile(at('focus.json'), 'utf8'), text);
  await focus.deleteSession(second);
  await assert.rejects(focus.renameSession(second, 'x'), fails('stale', /deleted/));
});

test('unknown fields and sessions that cannot be read stay in the file', async () => {
  const s = await focus.createSession({ items });
  const odd = { id: 'odd', shape: 'from a newer version' };
  await write('focus.json', { version: 1, later: true, sessions: { odd, [s.id]: { ...s, mood: 'good' } }, active: 'odd' });
  await focus.renameSession(s, 'Kept');
  const now = await read('focus.json');
  assert.deepEqual([now.later, now.active, now.sessions.odd, now.sessions[s.id].mood, now.sessions[s.id].title], [true, 'odd', odd, 'good', 'Kept']);
  await assert.rejects(focus.renameSession({ ...s, id: 'odd' }, 'x'), fails('refused', /cannot read/));
});

test('many changes at once are all kept', async () => {
  await Promise.all(Array.from({ length: 60 }, (_, i) => changeMap({ pins: { [`p${i}`]: { parent: 'r', dx: i, dy: 0 } } })));
  assert.equal(Object.keys((await read('state.json')).pins).length, 60);
});

test('the lock of a dead process is taken over after 3 seconds, and its leftovers go', async () => {
  await write('state.json.lock', 'dead');
  await write('state.json.dead.tmp', '{"half');
  const from = Date.now();
  await changeMap({ settings: { hold: 1 } });
  const waited = Date.now() - from;
  assert.ok(waited >= 2900 && waited < 6000, `waited ${waited} ms`);
  assert.deepEqual(await fs.readdir(folder), ['state.json']);
});

test('a missing file that sync still has to put back is not made new', async () => {
  const saved = { t: 1, v: { id: 's1' } };
  await write('sync.json', { version: 1, docs: { focus: { entries: { 'session|s1': saved } }, 'map-state': { entries: { 'pin|a': saved } } } });
  const before = await fs.readFile(at('sync.json'), 'utf8');
  await assert.rejects(focus.createSession({ items }), fails('refused', /put it back/));
  await assert.rejects(changeMap({ settings: { hold: 1 } }), fails('refused', /put it back/));
  assert.deepEqual(await fs.readdir(folder), ['sync.json']);
  assert.equal(await fs.readFile(at('sync.json'), 'utf8'), before);
});

test('with sync on and nothing saved yet, the first session and pin can be made', async () => {
  const gone = { t: 1, gone: true };
  await write('sync.json', { version: 1, docs: { focus: { entries: { active: { t: 1, v: null }, 'session|old': gone } } } });
  await focus.createSession({ items });
  await changeMap({ settings: { hold: 1 } });
  assert.deepEqual((await fs.readdir(folder)).sort(), ['focus.json', 'state.json', 'sync.json']);
});
