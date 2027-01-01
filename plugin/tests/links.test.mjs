// Do code references become links to the right file, and does everything else stay as written?
// Also covers exercise-root.mjs: exercises outside their repository, moved, renamed or gone.
//   node --test plugin/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'links.mjs');
const LINK_BASE = 'vscode://luutuankiet.teach-ide/open';
const REMOTE = 'https://example.com/acme/proj.git';
const RECORDS = 'def to_records(\n    a,\n):\n    x = 1\n    return x\n\nY = 2\n';

const base = realpathSync(mkdtempSync(join(tmpdir(), 'links-')));
const cache = join(base, 'cache');
const config = join(base, 'config');
const repo = join(base, 'work/proj');
const set = 'exercises/proj/20260102/alerts';
const exercise = join(base, set, '01-shout');
const movesFile = join(config, 'gh-md-editor/exercise-moves/moved.json');
test.after(() => rmSync(base, { recursive: true, force: true }));

function write(path, body) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, typeof body === 'string' ? body : JSON.stringify(body));
}

write(join(repo, 'src/app.py'), RECORDS);
write(join(repo, 'src/naïve file (1) [a].py'), 'Z = 1\n');
write(join(repo, 'jobs/sync/scripts/load.py'), 'print(1)\n');
execFileSync('git', ['init', '-q', repo]);
execFileSync('git', ['-C', repo, 'remote', 'add', 'origin', REMOTE]);
write(join(exercise, 'ex.py'), 'def cheer():\n    return 1\n');
write(join(exercise, 'snapshot/models.py'), 'A = 1\n');
write(join(exercise, '.grade/root.json'), { version: 1, root: repo, within: 'jobs/sync', remote: REMOTE });

let messages = 0;
/** What one batch is shown as, or null when the hook leaves it alone. */
function batch(delta, { cwd = repo, folder, message = `m${messages++}`, index = 0, final = true, raw } = {}) {
  const env = { ...process.env, HOME: base, XDG_CACHE_HOME: cache, XDG_CONFIG_HOME: config, TEACH_IDE_CHAT: '1', TEACH_IDE_LINK_BASE: LINK_BASE };
  for (const name of ['TEACH_IDE_EXERCISE_DIR', 'GH_MD_EDITOR_HOME']) delete env[name];
  if (folder) env.TEACH_IDE_EXERCISE_DIR = folder;
  const input = raw ?? JSON.stringify({ hook_event_name: 'MessageDisplay', session_id: 's', message_id: message, cwd, index, final, delta });
  const run = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', env });
  assert.equal(run.status, 0);
  assert.equal(run.stderr, '');
  return run.stdout ? JSON.parse(run.stdout).hookSpecificOutput.displayContent : null;
}

/** Where a link goes: [absolute path, line, endLine]. */
function target(shown) {
  const url = /\]\((\S+)\)/.exec(shown || '')?.[1];
  if (!url) return null;
  assert.ok(url.startsWith(`${LINK_BASE}?path=`), url);
  const query = new URL(url).searchParams;
  return [query.get('path'), query.get('line'), query.get('endLine')];
}

const APP = join(repo, 'src/app.py');

test('paths, bare names and symbols link to the file and its lines', () => {
  assert.deepEqual(target(batch('see src/app.py')), [APP, null, null]);
  assert.deepEqual(target(batch('see src/app.py:2')), [APP, '2', null]);
  assert.deepEqual(target(batch('see `src/app.py:2-4`')), [APP, '2', '4']);
  assert.deepEqual(target(batch('see app.py.')), [APP, null, null]);
  assert.deepEqual(target(batch(`see ${APP}:7`)), [APP, '7', null]);
  assert.deepEqual(target(batch('the `to_records` function')), [APP, '1', '5']);
});

test('what names nothing, and what is a link already, stays as written', () => {
  for (const text of ['no code here', 'src/gone.py:3', '`no_such_name`', 'https://a.example/src/app.py', '[app](src/app.py)']) {
    assert.equal(batch(text), null, text);
  }
});

test('a link to an exercise stays as written, and a file next to it still links', () => {
  const address = `vscode://luutuankiet.teach-ide/exercise?path=${encodeURIComponent(exercise)}`;
  for (const title of ['Shout', 'app.py', 'src/app.py:2', '`to_records`', 'Sum \\[a\\] src/app.py']) {
    const link = `[${title}](${address})`;
    for (const text of [link, `- ${link} alerts/01-shout (intro)`, `| ${link} | **${link}** |`]) assert.equal(batch(text), null, text);
    const shown = batch(`${link} uses src/app.py`);
    assert.ok(shown.startsWith(`${link} uses [src/app.py](`), shown);
  }
});

test('spaces, brackets and accented letters survive the trip', () => {
  const name = 'src/naïve file (1) [a].py';
  const shown = batch(`see \`${name}:1\``);
  assert.deepEqual(target(shown), [join(repo, name), '1', null]);
  assert.ok(!/[ ()[\]]/.test(/\]\((\S+)\)$/.exec(shown)[1]), 'nothing in the address can end the link early');
});

test('underscores at the edge of a name are escaped, so they do not turn it bold', () => {
  write(join(repo, 'pkg/__init__.py'), '');
  write(join(repo, 'pkg/my_file.py'), '');
  assert.ok(batch('See `pkg/__init__.py`.').includes('[pkg/\\_\\_init\\_\\_.py]('));
  assert.ok(batch('See `pkg/my_file.py`.').includes('[pkg/my_file.py]('));
});

test('a code block stays plain, also when it runs over two batches', () => {
  assert.equal(batch('```\nsrc/app.py\n```'), null);
  const first = batch('a\n```\nsrc/app.py\n', { message: 'two', final: false });
  const second = batch('src/app.py\n```\nsrc/app.py', { message: 'two', index: 1 });
  assert.equal(first, null);
  assert.ok(second.startsWith('src/app.py\n```\n[src/app.py]('), second);
  assert.deepEqual(readdirSync(join(cache, 'teach-ide/links')).filter((name) => name.includes('two')), [], 'state is cleaned up');
});

test('an exercise outside its repository links its own files, then those of the repository and project', () => {
  for (const place of [{ cwd: exercise }, { cwd: exercise, folder: exercise }, { cwd: join(exercise, 'snapshot'), folder: exercise }]) {
    assert.deepEqual(target(batch('see ex.py', place)), [join(exercise, 'ex.py'), null, null]);
    assert.deepEqual(target(batch('see snapshot/models.py:1', place)), [join(exercise, 'snapshot/models.py'), '1', null]);
    assert.deepEqual(target(batch('see src/app.py:2', place)), [APP, '2', null]);
    assert.deepEqual(target(batch('see scripts/load.py', place)), [join(repo, 'jobs/sync/scripts/load.py'), null, null]);
  }
});

test('a chat running in the repository links the files of its exercise', () => {
  assert.deepEqual(target(batch('see ex.py', { folder: exercise })), [join(exercise, 'ex.py'), null, null]);
});

test('a renamed repository is found by its remote; without a match the exercise still links', () => {
  const renamed = join(base, 'work/renamed');
  renameSync(repo, renamed);
  const found = target(batch('see src/app.py', { cwd: exercise }));
  const twin = join(base, 'work/twin');
  execFileSync('git', ['init', '-q', twin]);
  execFileSync('git', ['-C', twin, 'remote', 'add', 'origin', REMOTE]);
  const guess = batch('see src/app.py', { cwd: exercise });
  const own = target(batch('see ex.py', { cwd: exercise }));
  rmSync(twin, { recursive: true });
  renameSync(renamed, repo);
  assert.deepEqual(found, [join(renamed, 'src/app.py'), null, null]);
  assert.equal(guess, null, 'two repositories with that remote are a guess');
  assert.deepEqual(own, [join(exercise, 'ex.py'), null, null]);
});

test('an old path of a moved exercise opens its new place', () => {
  const old = join(base, 'old place/alerts/01-shout');
  write(movesFile, { version: 1, moved: { [old]: { path: exercise } } });
  assert.deepEqual(target(batch(`see \`${old}/ex.py:1\``)), [join(exercise, 'ex.py'), '1', null]);
  assert.deepEqual(target(batch('see ex.py:1', { cwd: old })), [join(exercise, 'ex.py'), '1', null], 'chat started in the old folder');
  write(movesFile, { version: 1, moved: { [old]: { deleted: true } } });
  assert.equal(batch(`see \`${old}/ex.py:1\``), null, 'deleted');
  for (const broken of ['{broken', { version: 2, moved: { [old]: { path: exercise } } }]) {
    write(movesFile, broken);
    assert.equal(batch(`see \`${old}/ex.py:1\``), null, 'unreadable list');
  }
  rmSync(movesFile);
});

test('a broken event prints nothing', () => {
  assert.equal(batch('', { raw: 'not json' }), null);
});
