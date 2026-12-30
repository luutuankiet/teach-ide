import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { checkHome, folderForNew, homeFolder, madeFor, mirrorOf, saveHome, today, withSetting } from '../skills/teach-ide/scripts/exercise-place.mjs';

const TEACH = path.join(import.meta.dirname, '../skills/teach-ide/scripts/teach.mjs');
const ENV = ['HOME', 'XDG_CONFIG_HOME', 'GH_MD_EDITOR_HOME'];
const before = ENV.map((name) => [name, process.env[name]]);
let top, home, shared, settings;

beforeEach(() => {
  top = realpathSync(mkdtempSync(path.join(tmpdir(), 'exercise-place-')));
  home = path.join(top, 'me');
  shared = path.join(home, 'dev', 'exercises');
  settings = path.join(home, '.config', 'gh-md-editor', 'settings.json');
  mkdirSync(home);
  process.env.HOME = home;
  delete process.env.XDG_CONFIG_HOME;
  delete process.env.GH_MD_EDITOR_HOME;
});
afterEach(() => {
  for (const [name, value] of before) if (value === undefined) delete process.env[name]; else process.env[name] = value;
  rmSync(top, { recursive: true, force: true });
});

const folder = (...parts) => { const dir = path.join(...parts); mkdirSync(dir, { recursive: true }); return dir; };
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { stdio: 'pipe' });
function repo(...parts) {
  const dir = folder(...parts);
  git(dir, 'init', '-q');
  git(dir, 'remote', 'add', 'origin', 'https://user:secret@example.com/acme/shop.git');
  return dir;
}
function set(text) { folder(path.dirname(settings)); writeFileSync(settings, typeof text === 'string' ? text : JSON.stringify(text)); }
function teach(...args) {
  const run = spawnSync(process.execPath, [TEACH, ...args], { cwd: home, encoding: 'utf8' });
  return { code: run.status, out: run.stdout, err: run.stderr };
}
function make(project, name) {
  const run = teach('new', '--project', project, '--new', name);
  assert.equal(run.code, 0, run.out + run.err);
  return /^made: (.+)$/m.exec(run.out)[1];
}
const rootOf = (dir) => JSON.parse(readFileSync(path.join(dir, '.grade', 'root.json'), 'utf8'));

test('a project keeps its path in the shared folder', async () => {
  const cases = [
    [repo(home, 'dev', 'shop'), 'shop'],
    [folder(home, 'dev', '.hidden', 'tmp'), '_hidden/tmp_'],
    [repo(home, 'work', 'api'), '_home/work/api'],
    [folder(top, 'srv', 'data'), path.join('_root', top, 'srv', 'data').split('/').map((n) => (n === 'tmp' ? 'tmp_' : n)).join('/')],
    [folder(home, 'dev'), '_no-repo'],
    [folder(shared), '_no-repo'],
  ];
  for (const [project, mirror] of cases) {
    assert.equal((await folderForNew(project)).folder, path.join(shared, mirror, today(), 'teaching-exercises'));
  }
  assert.equal(mirrorOf(null, shared), '_no-repo');
});

test('teach new writes root.json, links the packages, and the project finds its exercise again', () => {
  const shop = repo(home, 'dev', 'shop');
  folder(shop, 'node_modules');
  const dir = make(folder(shop, 'packages', 'web'), 'sql/01-keys');
  assert.equal(dir, path.join(shared, 'shop/packages/web', today(), 'teaching-exercises/sql/01-keys'));
  assert.deepEqual(rootOf(dir), { version: 1, root: shop, within: 'packages/web', remote: 'https://example.com/acme/shop.git' });
  assert.equal(madeFor(dir), path.join(shop, 'packages/web'));
  assert.equal(readlinkSync(path.join(shared, 'shop', 'node_modules')), '../../shop/node_modules');
  assert.match(teach('where', '--project', dir).out, new RegExp(`^project: ${shop}/packages/web$`, 'm'));
  assert.equal(existsSync(path.join(shop, 'tmp')), false);
  assert.equal(teach('new', '--project', shop, '--new', 'sql/01-keys').code, 1);
  assert.doesNotMatch(teach('check', dir).out, /root\.json/);
  rmSync(path.join(dir, '.grade', 'root.json'));
  assert.match(teach('check', dir).out, /root\.json is missing/);
});

test('a linked worktree belongs to its main checkout, and no project is recorded as none', () => {
  const shop = repo(home, 'dev', 'shop');
  git(shop, 'commit', '-q', '--allow-empty', '-m', 'first');
  git(shop, 'worktree', 'add', '-q', path.join(home, 'dev', 'shop-fix'));
  const dir = make(path.join(home, 'dev', 'shop-fix'), 'sql/01-keys');
  assert.ok(dir.startsWith(path.join(shared, 'shop') + path.sep));
  assert.equal(rootOf(dir).root, shop);

  const loose = make(folder(shared), 'sql/02-joins');
  assert.deepEqual(rootOf(loose), { version: 1, root: '', within: '' });
  assert.equal(madeFor(loose), null);
  assert.match(teach('where', '--project', loose).out, /\/_no-repo\//);
});

test('the setting moves the folder; a bad one stops new exercises but not reading', () => {
  const shop = repo(home, 'dev', 'shop');
  set('{\n  // mine\n  "exercises.home": "~/learn",\n}\n');
  assert.ok(make(shop, 'sql/01-keys').startsWith(path.join(home, 'learn', 'dev', 'shop')));
  for (const bad of ['relative/path', '/', '~', 5]) {
    set({ 'exercises.home': bad });
    assert.equal(teach('new', '--project', shop, '--new', 'sql/02-joins').code, 1, String(bad));
    assert.equal(homeFolder(), shared);
    assert.equal(teach('brief', '--project', shop).code, 0);
  }
  set('{ "token": "abc-secret" "x": 1 }');
  const run = teach('where', '--project', shop);
  assert.match(run.out, /note: .*cannot be read.*default folder/);
  assert.doesNotMatch(run.out + run.err, /secret/);
  assert.throws(() => saveHome('~/learn'), (e) => /cannot be read/.test(e.message) && !/secret/.test(e.message));
});

test('GH_MD_EDITOR_HOME names the settings, and a practice space keeps exercises in the project', async () => {
  const shop = repo(home, 'dev', 'shop');
  process.env.GH_MD_EDITOR_HOME = folder(top, 'space', 'state');
  writeFileSync(path.join(folder(top, 'space', 'state', 'config'), 'settings.json'), JSON.stringify({ 'exercises.home': path.join(top, 'other') }));
  assert.equal(homeFolder(), path.join(top, 'other'));
  writeFileSync(path.join(top, 'space', '.gmd-demo'), '');
  assert.equal(homeFolder(), null);
  assert.equal((await folderForNew(shop)).folder, path.join(shop, 'tmp', today(), 'teaching-exercises'));
});

test('saving the folder keeps comments and other settings, in a file only the owner reads', () => {
  const text = '{\n  // keep me\n  "a": "x, }", /* and me */\n  "exercises.home": "~/old", // here\n  "list": [1, 2,],\n}\n';
  set(text);
  saveHome('~/learn');
  assert.equal(readFileSync(settings, 'utf8'), text.replace('~/old', '~/learn'));
  assert.equal(statSync(settings).mode & 0o777, 0o600);
  assert.deepEqual(readdirSync(path.dirname(settings)), ['settings.json']);
  assert.equal(withSetting('{\n  // c\n  "a": 1\n}\n', 'k', 'v'), '{\n  "k": "v",\n  // c\n  "a": 1\n}\n');
  assert.throws(() => saveHome('/'), /cannot be \//);
  rmSync(settings);
  saveHome('~/learn');
  assert.deepEqual(JSON.parse(readFileSync(settings, 'utf8')), { 'exercises.home': '~/learn' });
  assert.match(checkHome(repo(home, 'dev', 'shop')).warning, /inside a (git repo|folder named tmp)/);
});

test('old exercises in tmp and deep ones in the shared folder are listed, ignored folders are not', () => {
  const shop = repo(home, 'dev', 'shop');
  const card = (dir) => { writeFileSync(path.join(folder(dir, '.grade'), 'lesson.json'), '{"principle":"p","pattern":"keys"}'); };
  card(path.join(shop, 'tmp/20250101/teaching-exercises/old/01-a'));
  card(path.join(shared, 'a/b/c/d/e/f/g/h/i/j/k/20250101/teaching-exercises/deep/01-a'));
  card(path.join(shared, 'skipped/20250101/teaching-exercises/gone/01-a'));
  const found = () => teach('search', 'keys', '--project', shop).out;
  assert.match(found(), /gone\/01-a/);
  set({ 'exercises.ignoredFolders': ['~/dev/exercises/skipped'] });
  assert.match(found(), /old\/01-a/);
  assert.match(found(), /deep\/01-a/);
  assert.doesNotMatch(found(), /gone\/01-a/);
});
