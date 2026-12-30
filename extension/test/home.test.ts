// The home's database: whatever happens to it, the answer is the one the small files give.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { build } from 'esbuild';
import { openHome, type Home } from '../src/home/home.ts';
import { tracked } from '../src/home/sources.ts';
// @ts-ignore: plain JS shared with the plugin
import { homeData } from '../../plugin/skills/teach-ide/scripts/home-data.mjs';
// @ts-ignore: plain JS shared with the plugin
import { addExercise, inventLearner, pass, put } from '../../plugin/tests/invented-learner.mjs';

const HERE = import.meta.dirname;
const WORKER = path.join(HERE, '../src/home/worker.ts');
const HOME = path.join(HERE, '../src/home/home.ts');
const STARTER = path.resolve(HERE, '../../plugin/skills/teach-ide/scripts/skill-map.json');
const temp = fs.mkdtempSync(path.join(tmpdir(), 'home-db-'));
const opened: Home[] = [];
after(async () => { await Promise.all(opened.map((h) => h.close())); fs.rmSync(temp, { recursive: true, force: true }); });

let count = 0;
function place() {
  const root = path.join(temp, String(++count));
  fs.mkdirSync(path.join(root, 'learner'), { recursive: true });
  const at = inventLearner(path.join(root, 'learner')) as Record<'home' | 'config' | 'oven' | 'shop' | 'shared', string> & { dirs: Record<string, string> };
  process.env.HOME = at.home;
  delete process.env.XDG_CONFIG_HOME;
  delete process.env.GH_MD_EDITOR_HOME;
  const folder = path.join(root, 'storage');
  const open = async (where = folder) => {
    const home = await openHome({ folder: where, projects: () => [at.oven], starterFile: STARTER, workerFile: WORKER });
    opened.push(home);
    return home;
  };
  return { at, root, folder, open, truth: () => JSON.parse(JSON.stringify(homeData([at.oven], { starterFile: STARTER }))) };
}
const databases = (folder: string) => fs.readdirSync(folder).filter((name) => name.endsWith('.db')).sort();
const settle = () => new Promise((done) => setTimeout(done, 80)); // files just written are read twice

test('edits, additions and removals: a gradual refresh equals a rebuild from nothing', async () => {
  const { at, root, open, truth } = place();
  const home = await open();
  assert.equal(home.current(), null);
  let heard = 0;
  home.onChange(() => heard++);
  assert.deepEqual(await home.refresh(), truth());
  const attempts = path.join(at.dirs.trying, '.grade', 'attempts.jsonl');
  const guesses = path.join(at.config, 'map', 'guesses.json');
  const steps: Record<string, () => void> = {
    'a new try': () => fs.appendFileSync(attempts, `${JSON.stringify(pass('09'))}\n`),
    'a changed card': () => put(path.join(at.dirs.marked, '.grade', 'lesson.json'), { principle: 'Cut deep.', nodes: ['bakery.crust'] }),
    'a new exercise': () => addExercise(path.join(at.oven, 'tmp', '20260311'), 'dough/03-fold', { nodes: ['bakery.dough'] }),
    'a folder that becomes an exercise': () => { fs.mkdirSync(path.join(at.dirs.passed, '../04-later/.grade'), { recursive: true }); },
    'an exercise removed': () => fs.rmSync(at.dirs.passedToo, { recursive: true }),
    'a roadmap removed': () => fs.rmSync(path.join(at.config, 'roadmaps', 'roadmap-bakery.json')),
    'a file broken': () => put(guesses, '{'),
    'a setting': () => put(path.join(at.config, 'settings.json'), { 'exercises.ignoredFolders': [at.shop] }),
  };
  for (const [name, change] of Object.entries(steps)) {
    const before = heard;
    change();
    assert.deepEqual(await home.refresh(), truth(), name);
    assert.equal(heard, before + 1, `${name}: one change event`);
  }
  const fresh = path.join(root, 'fresh');
  assert.deepEqual(await (await open(fresh)).refresh(), home.current());
});

test('an unchanged learner is not read again, and a new window has the saved answer at once', async () => {
  const { open, truth } = place();
  const home = await open();
  await settle();
  await home.refresh();
  let heard = 0;
  home.onChange(() => heard++);
  await home.refresh();
  assert.equal(home.status.didRead, false);
  assert.equal(home.status.storage, 'file');
  assert.equal(heard, 0);
  assert.deepEqual((await open()).current(), truth());
});

test('every file the plugin reads is watched for changes', () => {
  const { at, truth } = place();
  const { sources } = tracked(truth);
  const expected = [
    ...['lesson.json', 'attempts.jsonl', 'root.json'].map((f) => path.join(at.dirs.passed, '.grade', f)),
    path.join(at.dirs.passed, '../topic.json'), at.oven, at.shared, path.join(at.config, 'exercises'),
    ...['settings.json', 'exercise-moves/moved.json', 'roadmaps', 'roadmaps/progress-bakery.json', 'roadmaps/skill-map.json', 'map/focus.json', 'map/state.json', 'map/guesses.json'].map((f) => path.join(at.config, f)),
    STARTER,
  ];
  assert.deepEqual(expected.filter((file) => !sources.has(file)), []);
  assert.throws(() => tracked(() => { throw new Error('stop'); }), /stop/);
  const reader = fs.readFileSync;
  syncBuiltinESMExports();
  assert.equal(fs.readFileSync, reader);
  assert.equal(tracked(() => 1).sources.size, 0);
});

test('two programs that refresh while files change end with the same right answer', async () => {
  const { at, folder, open, truth } = place();
  const args = ['--experimental-strip-types', '--no-warnings', path.join(HERE, 'home-refresh.mjs'), HOME, WORKER, folder, STARTER, at.oven];
  const run = () => new Promise<string>((done, fail) => {
    const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.on('data', (d) => out += d);
    child.on('close', (code) => (code === 0 ? done(out) : fail(new Error(`ended with ${code}`))));
  });
  let isRunning = true;
  const edits = (async () => {
    for (let i = 0; isRunning; i++) {
      put(path.join(at.dirs.passed, '.grade', 'lesson.json'), { principle: `Edit ${i}` });
      await new Promise((done) => setTimeout(done, 15));
    }
  })();
  await Promise.all([run(), run(), run()]);
  isRunning = false;
  await edits;
  const answers = (await Promise.all([run(), run()])).map((out) => JSON.parse(out));
  for (const { data, status } of answers) {
    assert.deepEqual(data, truth());
    assert.equal(status.storage, 'file');
  }
  const home = await open();
  assert.deepEqual(home.current(), truth());
  assert.deepEqual(databases(folder), ['home-2-1.db']);
});

test('a damaged file is left where it is and a new one takes over', async () => {
  const { folder, open, truth } = place();
  await (await open()).refresh();
  await Promise.all(opened.splice(0).map((h) => h.close()));
  const first = path.join(folder, 'home-2-1.db');
  fs.writeFileSync(first, Buffer.alloc(20_000, 'x'));
  assert.deepEqual(await (await open()).refresh(), truth());
  assert.deepEqual(databases(folder), ['home-2-1.db', 'home-2-2.db']);

  // Damage that a check of the file does not see: the saved answer is another text.
  const db = new DatabaseSync(path.join(folder, 'home-2-2.db'));
  db.exec("UPDATE answer SET body = '{}'");
  db.close();
  const home = await open();
  assert.equal(home.current(), null);
  assert.deepEqual(await home.refresh(), truth());
  assert.equal(home.status.storage, 'file');
  assert.deepEqual(databases(folder), ['home-2-1.db', 'home-2-2.db', 'home-2-3.db']);
});

test('files of an older version are not read; ours go after a month, all others stay', async () => {
  const { folder, open, truth } = place();
  const old = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
  const ours = ['home-1-1.db', 'home-1-1.db-wal', 'home-1-1.db-shm'];
  const others = ['home-1.db', 'my-home-1-1.db', 'home-1-1.db.bak', 'home-1-x.db', 'notes.txt'];
  for (const name of [...ours, ...others]) { put(path.join(folder, name), 'x'); fs.utimesSync(path.join(folder, name), old, old); }
  put(path.join(folder, 'home-1-2.db'), 'x');
  const home = await open();
  assert.equal(home.current(), null);
  assert.deepEqual(await home.refresh(), truth());
  const left = fs.readdirSync(folder).filter((name) => !name.startsWith('home-2-'));
  assert.deepEqual(left.sort(), [...others, 'home-1-2.db'].sort());
});

test('a deleted database is made again with the same answer', async () => {
  const { folder, open } = place();
  const before = await (await open()).refresh();
  await Promise.all(opened.splice(0).map((h) => h.close()));
  fs.rmSync(folder, { recursive: true });
  const home = await open();
  assert.equal(home.current(), null);
  assert.deepEqual(await home.refresh(), before);
  assert.deepEqual(databases(folder), ['home-2-1.db']);
});

test('without a usable file the answers come from memory and are the same', async () => {
  const { at, root, open, truth } = place();
  put(path.join(root, 'a-file'), '');
  const home = await open(path.join(root, 'a-file', 'storage'));
  assert.deepEqual(await home.refresh(), truth());
  assert.equal(home.status.storage, 'memory');
  assert.match(home.status.note!, /ENOTDIR/);
  fs.appendFileSync(path.join(at.dirs.trying, '.grade', 'attempts.jsonl'), `${JSON.stringify(pass('09'))}\n`);
  assert.deepEqual(await home.refresh(), truth());
  await settle();
  await home.refresh();
  await home.refresh();
  assert.equal(home.status.didRead, false);
});

// TEACH_IDE_RUNTIMES: editor programs, split by ":", to run the bundle in, without a window.
for (const runtime of [process.execPath, ...(process.env.TEACH_IDE_RUNTIMES ?? '').split(':').filter(Boolean)]) {
  test(`the bundle opens node:sqlite and hides only its warning, in ${path.basename(runtime)}`, async (t) => {
    const { at, root, folder, truth } = place();
    const common = { bundle: true, minify: true, platform: 'node', format: 'cjs', target: 'node20', logLevel: 'silent' } as const;
    const [home, worker] = ['home.cjs', 'worker.cjs'].map((name) => path.join(root, name));
    await build({ ...common, entryPoints: [HOME], outfile: home });
    await build({ ...common, entryPoints: [WORKER], outfile: worker, footer: { js: "process.emitWarning('another warning', 'ExperimentalWarning');" } });
    const run = spawnSync(runtime, [path.join(HERE, 'home-refresh.mjs'), home, worker, folder, STARTER, at.oven], {
      encoding: 'utf8', env: { PATH: process.env.PATH, HOME: at.home, TZ: process.env.TZ, ELECTRON_RUN_AS_NODE: '1' },
    });
    assert.equal(run.status, 0, run.stderr);
    const { data, status } = JSON.parse(run.stdout);
    assert.deepEqual(data, truth());
    assert.equal(status.storage, 'file', status.note);
    assert.doesNotMatch(run.stderr, /SQLite/);
    assert.match(run.stderr, /another warning/);
    t.diagnostic(spawnSync(runtime, ['-p', '`node ${process.versions.node}, electron ${process.versions.electron}, sqlite ${process.versions.sqlite}`'], { encoding: 'utf8', env: { ELECTRON_RUN_AS_NODE: '1' } }).stdout.trim());
  });
}
