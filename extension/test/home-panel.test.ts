// What the exercise home does with messages, files and its tab, with stand-ins for the editor and the database.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { build } from 'esbuild';
import { homeFixture } from './home-fixture.ts';
import { learnerFolder } from './learner-folder.ts';

const FAKES: Record<string, string> = {
  vscode: `
    const { fake } = globalThis, event = (name) => (run) => { fake.on[name] = run; return { dispose() {} }; };
    export class Disposable { constructor(dispose) { this.dispose = dispose; } static from(...all) { return new Disposable(() => all.forEach((one) => one.dispose())); } }
    export class RelativePattern { constructor(base, pattern) { this.at = base.fsPath + ' ' + pattern; } }
    export const Uri = { file: (fsPath) => ({ fsPath }), joinPath: ({ fsPath }, ...more) => ({ fsPath: [fsPath, ...more].join('/'), toString() { return this.fsPath; } }) };
    export const ViewColumn = { Active: -1 };
    export const commands = { registerCommand: (id, run) => { fake.commands[id] = run; return { dispose() {} }; }, executeCommand: async (...call) => { fake.ran.push(call); } };
    export const workspace = { workspaceFolders: [], onDidChangeWorkspaceFolders: event('folders'), createFileSystemWatcher: ({ at }) => {
      const watcher = { dispose() { delete fake.watched[at]; } }; for (const on of ['onDidCreate', 'onDidChange', 'onDidDelete']) watcher[on] = (run) => { fake.watched[at] = run; return { dispose() {} }; }; return watcher; } };
    export const window = { showWarningMessage: async (text) => { fake.warned.push(text); }, createWebviewPanel: () => fake.panel(), registerWebviewPanelSerializer: (type, one) => { fake.restore = one.deserializeWebviewPanel; return { dispose() {} }; } };`,
  './home': `export const openHome = async (options) => { globalThis.fake.options = options; return globalThis.fake.home; };`,
};
const bundle = await build({
  entryPoints: [path.join(import.meta.dirname, '../src/home/panel.ts')], bundle: true, format: 'esm', platform: 'node', write: false,
  plugins: [{ name: 'fakes', setup(b) {
    b.onResolve({ filter: /^(vscode|\.\/home)$/ }, ({ path: name }) => ({ path: name, namespace: 'fake' }));
    b.onLoad({ filter: /.*/, namespace: 'fake' }, ({ path: name }) => ({ contents: FAKES[name], loader: 'js' }));
  } }],
});
const code = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`;
const settle = () => new Promise((done) => { setTimeout(done, 20); });

async function start() {
  const data = homeFixture(4), dir = data.exercises[0].dir, stored = new Map<string, unknown>();
  const fake: any = (globalThis as any).fake = { on: {}, commands: {}, ran: [], warned: [], watched: {}, posted: [], logged: [], revealed: [], panels: [], refreshes: 0 };
  fake.home = { current: () => data, onChange: (run: unknown) => { fake.newData = run; }, refresh: async () => { fake.refreshes++; if (fake.broken) throw new Error('no disk'); }, close: async () => { fake.closed = true; } };
  fake.panel = () => {
    const panel: any = { visible: true, shown: 0, reveal() { panel.shown++; }, dispose() { panel.end?.(); }, onDidDispose: (run: unknown) => { panel.end = run; }, onDidChangeViewState: (run: any) => { panel.see = (visible: boolean) => { panel.visible = visible; run({ webviewPanel: panel }); }; },
      webview: { cspSource: 'x', asWebviewUri: String, postMessage: async (m: unknown) => { fake.posted.push(m); }, onDidReceiveMessage: (run: unknown) => { panel.say = run; } } };
    fake.panels.push(panel);
    return panel;
  };
  const { registerHome } = await import(`${code}#${Math.random()}`);
  const context = { extensionUri: { fsPath: '/ext' }, asAbsolutePath: (file: string) => `/ext/${file}`, globalStorageUri: { fsPath: '/store' }, globalState: { get: (key: string) => stored.get(key), update: async (key: string, value: unknown) => { stored.set(key, value); } } };
  const home = registerHome(context, { find: async (at: string) => ({ dir: at, name: 'one' }), reveal: async (e: unknown) => { fake.revealed.push(e); }, log: (text: string) => fake.logged.push(text) });
  return { fake, home, dir, stored, types: () => fake.posted.map((m: any) => m.type) };
}

test('one tab: opening again shows it, and a second restored one is closed', async () => {
  const { fake } = await start();
  fake.commands['teachIde.home']();
  fake.commands['teachIde.home']();
  assert.deepEqual([fake.panels.length, fake.panels[0].shown], [1, 1]);
  const other = fake.panel();
  let closed = false;
  other.end = () => { closed = true; };
  await fake.restore(other);
  assert.ok(closed);
});

test('a ready page gets the last view and the saved data, then a refresh', async () => {
  const { fake, stored, types } = await start();
  const view = { page: 'map', pages: {} };
  stored.set('homeView', view);
  await fake.restore(fake.panel());
  await fake.panels[0].say({ type: 'ready' });
  assert.deepEqual(types(), ['view', 'busy', 'data', 'busy']);
  assert.equal(fake.refreshes, 1);
  assert.equal(fake.options.workerFile, '/ext/dist/home-worker.js');
  fake.broken = true;
  await fake.panels[0].say({ type: 'refresh' });
  assert.deepEqual(types().slice(-3), ['busy', 'failed', 'busy']);
});

test('only known actions on listed exercises run', async () => {
  const { fake, dir, stored } = await start();
  fake.commands['teachIde.home']();
  const { say } = fake.panels[0];
  await say({ type: 'ready' });
  for (const action of ['open', 'check', 'chat', 'reveal']) await say({ type: 'exercise', action, dir });
  assert.deepEqual(fake.ran.map(([id, e]: any) => [id, e.dir]), [['teachIde.open', dir], ['teachIde.check', dir], ['teachIde.chatAbout', dir]]);
  assert.equal(fake.revealed.length, 1);
  await say({ type: 'exercise', action: 'open', dir: '/etc' });
  await say({ type: 'exercise', action: 'rm', dir });
  await say({ command: 'workbench.action.quit' });
  assert.deepEqual([fake.ran.length, fake.warned.length, fake.logged.length], [3, 1, 2]);
  await say({ type: 'view', view: { page: 'focus', pages: {} } });
  assert.deepEqual(stored.get('homeView'), { page: 'focus', pages: {} });
});

test('a search is answered with its own id; one that fails is said and logged', async () => {
  const { fake } = await start();
  fake.commands['teachIde.home']();
  const { say } = fake.panels[0], found = { hits: [], total: 0, isExact: true, isNamed: false, noSuchName: null };
  fake.home.search = async (query: string) => { if (query === 'bad') throw new Error('no index'); return { ...found, query }; };
  await say({ type: 'search', id: 7, query: 'cache' });
  assert.deepEqual(fake.posted.at(-1), { type: 'found', id: 7, found: { ...found, query: 'cache' } });
  assert.equal(fake.logged.length, 0);
  await say({ type: 'search', id: 8, query: 'bad' });
  assert.deepEqual(fake.posted.at(-1), { type: 'found', id: 8, found: null });
  assert.equal(fake.logged.length, 1);
  assert.match(fake.logged[0], /search: Error: no index/);
});

test('many file changes are one refresh; a hidden tab waits until it is shown', async (t) => {
  const { fake, home } = await start();
  fake.commands['teachIde.home']();
  const [panel] = fake.panels;
  await panel.say({ type: 'ready' });
  const watched = Object.keys(fake.watched);
  assert.equal(watched.length, 4);
  assert.ok(watched.includes('/learner/exercises/project/teaching-exercises */*/.grade/*'));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (let n = 0; n < 5; n++) for (const run of Object.values<any>(fake.watched)) run();
  t.mock.timers.tick(2000);
  panel.see(false);
  home.changed();
  t.mock.timers.tick(2000);
  t.mock.timers.reset();
  await settle();
  assert.equal(fake.refreshes, 2);
  panel.see(true);
  await settle();
  assert.equal(fake.refreshes, 3);
  panel.dispose();
  assert.deepEqual(fake.watched, {});
  home.dispose();
  await settle();
  assert.ok(fake.closed);
});

test('a mark by hand is written and brings new data; one that cannot be saved is said', async () => {
  const { fake, dir } = await start();
  fake.commands['teachIde.home']();
  const [panel] = fake.panels, learner = learnerFolder();
  try {
    await panel.say({ type: 'ready' });
    const real = path.join(learner.project, 'teaching-exercises/loops/03-nested');
    fake.home.current().exercises[0].dir = real;
    const mark = (at: string) => panel.say({ type: 'save', save: { mark: { dir: at, done: true } } });
    await mark(real);
    assert.match(readFileSync(path.join(real, '.grade/attempts.jsonl'), 'utf8'), /"event":"manual-complete"/);
    assert.deepEqual([fake.refreshes, fake.warned.length], [2, 0]);
    await mark(dir);
    assert.deepEqual([fake.refreshes, fake.warned.length], [2, 1]);
  } finally { learner.end(); }
});

test('a focus change is saved, then new data, then the answer; it comes again when the tab is shown', async () => {
  const { fake, types } = await start();
  fake.commands['teachIde.home']();
  const [panel] = fake.panels, learner = learnerFolder();
  try {
    await panel.say({ type: 'ready' });
    fake.home.refresh = async () => { fake.newData(fake.home.current()); };
    const focus = (change: object) => panel.say({ type: 'save', save: { focus: change } });
    await focus({ ask: 5, do: 'create', title: 'Loops', items: [], active: true });
    assert.deepEqual(types().slice(-4), ['busy', 'data', 'busy', 'saved']);
    const { ask, session, problem } = fake.posted.at(-1);
    assert.deepEqual([ask, session.title, problem], [5, 'Loops', null]);
    const { id, notesAt } = session;
    await focus({ ask: 6, do: 'finish', expect: { id, notesAt, updatedAt: '2026-01-01T00:00:00.000Z' } });
    const refused = fake.posted.at(-1);
    assert.deepEqual([refused.ask, refused.session, types().at(-3)], [6, null, 'data']);
    assert.match(refused.problem, /changed somewhere else/);
    fake.posted.length = 0;
    panel.see(false);
    panel.see(true);
    assert.deepEqual(fake.posted.find((m: any) => m.type === 'saved'), refused);
  } finally { learner.end(); }
});

/** The learner's map folder, in a temporary place. */
function mapFolder(t: TestContext): string {
  const before = { XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME, GH_MD_EDITOR_HOME: process.env.GH_MD_EDITOR_HOME };
  const home = mkdtempSync(path.join(tmpdir(), 'teach-ide-pins-'));
  process.env.GH_MD_EDITOR_HOME = home;
  t.after(() => {
    for (const [name, value] of Object.entries(before)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
    rmSync(home, { recursive: true });
  });
  const folder = path.join(home, 'config', 'map');
  mkdirSync(folder, { recursive: true });
  return folder;
}
const pinAt = (dx: number) => ({ parent: 'r', dx, dy: 0 });
const savePins = (fake: any, pins: unknown) => fake.panels[0].say({ type: 'save', save: { pins } });
const refusals = (fake: any) => fake.posted.filter((m: any) => m.type === 'pinsRefused');

test('quick moves are saved in their order, other pins stay, and null puts an item back', async (t) => {
  const state = path.join(mapFolder(t), 'state.json'), { fake } = await start();
  await fake.restore(fake.panel());
  await Promise.all([savePins(fake, { other: pinAt(1), back: pinAt(1) }), ...Array.from({ length: 10 }, (_, n) => savePins(fake, { a: pinAt(n) })), savePins(fake, { back: null })]);
  assert.deepEqual(JSON.parse(readFileSync(state, 'utf8')).pins, { other: pinAt(1), a: pinAt(9) });
  assert.deepEqual(refusals(fake), []);
});

test('refused pins go back to the page with the reason, and the next save still works', async (t) => {
  const folder = mapFolder(t), state = path.join(folder, 'state.json'), { fake } = await start();
  const isRefused = async (pins: unknown, why: RegExp) => {
    const before = refusals(fake).length;
    await savePins(fake, pins);
    const all = refusals(fake);
    assert.equal(all.length, before + 1);
    assert.deepEqual(all.at(-1).pins, pins);
    assert.match(all.at(-1).message, why);
  };
  await fake.restore(fake.panel());
  writeFileSync(state, '{ "version": 1, ');
  await isRefused({ a: pinAt(1) }, /not valid JSON/);
  rmSync(state);
  await isRefused({ ['x'.repeat(501)]: pinAt(1) }, /needs the id of a map item/);
  writeFileSync(path.join(folder, 'sync.json'), JSON.stringify({ docs: { 'map-state': { entries: { 'pins/a': {} } } } }));
  await isRefused({ a: pinAt(1) }, /still has to put it back/);
  rmSync(path.join(folder, 'sync.json'));
  // Another program that takes the lock again and again.
  const lock = `${state}.lock`, hold = () => writeFileSync(lock, 'other');
  hold();
  const holding = setInterval(hold, 200);
  await isRefused({ a: pinAt(1) }, /Another program is saving/).finally(() => clearInterval(holding));
  rmSync(lock);
  assert.deepEqual([fake.warned, fake.refreshes], [[], 0]);
  await savePins(fake, { a: pinAt(2) });
  assert.deepEqual(JSON.parse(readFileSync(state, 'utf8')).pins, { a: pinAt(2) });
});
