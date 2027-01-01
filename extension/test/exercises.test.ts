import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { appendAttempt, deleteTranscript, entrypoint, findExercises, readExercise, readRoadmaps, summarise, taskFile, transcripts } from '../src/exercises.ts';

async function workspace(files: Record<string, string>): Promise<string> {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'teach-ide-test-')));
  for (const [name, text] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await fs.writeFile(path.join(root, name), text);
  }
  return root;
}
const log = (...rows: object[]) => rows.map((row, i) => JSON.stringify({ ts: `2026-01-01T00:00:0${i}Z`, eid: `id-${i}`, ...row })).join('\n');

test('finds exercises in the folder and in dated tmp folders, by topic', async () => {
  const root = await workspace({
    'teaching-exercises/generators/01-lazy/ex.py': '',
    'teaching-exercises/generators/01-lazy/README.md': 'Entrypoint: src/main.py\n',
    'teaching-exercises/generators/01-lazy/src/main.py': '',
    'tmp/20260101/teaching-exercises/sql/01-joins/ex.sql': '',
    'node_modules/x/teaching-exercises/no/01-no/ex.js': '',
    'teaching-exercises/generators/empty/.keep': '',
  });
  const found = await findExercises([root], true);
  assert.deepEqual(found.map((e) => [e.topic, e.name, e.entry, e.state]).sort(), [['generators', '01-lazy', 'src/main.py', 'new'], ['sql', '01-joins', 'ex.sql', 'new']]);
});

const card = (entry: unknown) => JSON.stringify({ version: 1, principle: 'Sort before you group.', entry });
const TASK = '"""\nStory\n  The bakery counts its loaves twice.\n\nGoal\n  Count each loaf once.\n"""\n';

test('an exercise without a README opens on the entry of its card, and its task is there', async () => {
  const root = await workspace({
    'teaching-exercises/bakery/01-loaves/.grade/lesson.json': card('src/count.py'),
    'teaching-exercises/bakery/01-loaves/src/count.py': TASK,
    'teaching-exercises/bakery/01-loaves/ex.py': '',
  });
  const [found] = await findExercises([root], true);
  assert.equal(found.entry, 'src/count.py');
  assert.deepEqual(await taskFile(found.dir), { file: path.join(found.dir, 'src/count.py'), isReadme: false });
});

test('the entry of the card comes before the Entrypoint line of a README', async () => {
  const root = await workspace({ 'a/.grade/lesson.json': card('one.py'), 'a/README.md': 'Entrypoint: two.py\n', 'a/one.py': '', 'a/two.py': '' });
  const dir = path.join(root, 'a');
  assert.equal(await entrypoint(dir), 'one.py');
  assert.deepEqual(await taskFile(dir), { file: path.join(dir, 'README.md'), isReadme: true });
});

test('an entry that leaves the exercise, does not exist or is not a file is ignored', async () => {
  const root = await workspace({ 'a/ex.py': TASK, 'a/main.py': '', 'a/src/x.py': '', 'secret.txt': '' });
  const dir = path.join(root, 'a');
  await fs.mkdir(path.join(dir, '.grade'));
  await fs.symlink(path.join(root, 'secret.txt'), path.join(dir, 'link.txt'));
  for (const entry of ['../secret.txt', path.join(root, 'secret.txt'), 'link.txt', 'gone.py', 'src', '', 7]) {
    await fs.writeFile(path.join(dir, '.grade/lesson.json'), card(entry));
    assert.equal(await entrypoint(dir), 'ex.py', `without a README: ${entry}`);
    assert.deepEqual(await taskFile(dir), { file: path.join(dir, 'ex.py'), isReadme: false });
  }
  await fs.writeFile(path.join(dir, 'README.md'), 'Entrypoint: main.py\n');
  for (const entry of ['../secret.txt', 'gone.py']) {
    await fs.writeFile(path.join(dir, '.grade/lesson.json'), card(entry));
    assert.equal(await entrypoint(dir), 'main.py', `with a README: ${entry}`);
  }
});

test('an older exercise opens as before, with its task in the README', async () => {
  const root = await workspace({ 'a/.grade/lesson.json': card(undefined), 'a/README.md': '# Loaves\n\nEntrypoint: main.py\n', 'a/ex.py': '', 'a/main.py': '', 'b/README.md': '# Only text\n', 'b/ex.sql': '', 'b/ex.py': '', 'c/.keep': '' });
  assert.equal(await entrypoint(path.join(root, 'a')), 'main.py');
  assert.deepEqual(await taskFile(path.join(root, 'a')), { file: path.join(root, 'a/README.md'), isReadme: true });
  assert.equal(await entrypoint(path.join(root, 'b')), 'ex.py');
  assert.equal(await taskFile(path.join(root, 'c')), null);
});

test('an entrypoint outside the exercise is ignored', async () => {
  const root = await workspace({ 'a/ex.py': '', 'a/README.md': 'Entrypoint: ../secret.txt', 'secret.txt': '' });
  assert.equal(await entrypoint(path.join(root, 'a')), 'ex.py');
});

test('attempts decide the state', () => {
  assert.equal(summarise('').state, 'new');
  const retry = summarise(log({ event: 'graded', verdict: 'retry', message: 'Almost', session_id: 'session-1' }));
  assert.deepEqual(retry, { state: 'attempted', tries: 1, message: 'Almost', lastSession: 'session-1', missed: true });
  const pass = summarise(`${log({ event: 'graded', verdict: 'retry' }, { event: 'graded', verdict: 'pass', session_id: 'session-2' }, { event: 'chat-deleted', session_id: 'session-2' })}\n{"torn`);
  assert.deepEqual([pass.state, pass.tries, pass.lastSession], ['done', 2, undefined]);
  assert.equal(summarise(log({ event: 'manual-complete', verdict: 'pass' }, { event: 'reopened' })).state, 'new');
});

test('an added attempt is one line with a time and an id', async () => {
  const root = await workspace({ 'ex.py': '' });
  const config = await workspace({});
  delete process.env.GH_MD_EDITOR_HOME;
  process.env.XDG_CONFIG_HOME = config; // an attempt also writes the exercise's record there
  await appendAttempt(root, { event: 'graded', verdict: 'pass', message: 'two\nlines', session_id: null });
  const text = await fs.readFile(path.join(root, '.grade/attempts.jsonl'), 'utf8');
  assert.equal(text.split('\n').length, 2);
  assert.deepEqual(Object.keys(JSON.parse(text)), ['ts', 'eid', 'event', 'verdict', 'message', 'session_id']);
  assert.equal((await readExercise(root))?.state, 'done');
  const records = await fs.readdir(path.join(config, 'gh-md-editor/exercises'));
  assert.equal(records.length, 1);
  assert.equal(JSON.parse(await fs.readFile(path.join(config, 'gh-md-editor/exercises', records[0]), 'utf8')).path, root);
});

test('deletes one transcript and nothing for an id that is not one', async () => {
  const root = await workspace({ 'projects/p/aaaaaaaa-1.jsonl': '', 'projects/p/bbbbbbbb-2.jsonl': '' });
  process.env.CLAUDE_CONFIG_DIR = root;
  await deleteTranscript('aaaaaaaa-1');
  await deleteTranscript('../p/bbbbbbbb-2');
  assert.deepEqual(await fs.readdir(path.join(root, 'projects/p')), ['bbbbbbbb-2.jsonl']);
  assert.equal((await transcripts('bbbbbbbb-2')).length, 1);
});

// The fixture was written by gh-md-editor's own store.
test('reads a roadmap gh-md-editor wrote, and skips a broken one', async () => {
  const root = await workspace({ 'roadmaps/roadmap-broken.json': '{' });
  await fs.cp(path.join(import.meta.dirname, 'fixtures/gh-md-editor-config/roadmaps'), path.join(root, 'gh-md-editor/roadmaps'), { recursive: true });
  await fs.cp(path.join(root, 'roadmaps'), path.join(root, 'gh-md-editor/roadmaps'), { recursive: true });
  delete process.env.GH_MD_EDITOR_HOME;
  process.env.XDG_CONFIG_HOME = root;
  assert.deepEqual(await readRoadmaps(), [{
    title: 'Python for data work',
    nodes: [{ title: 'Generators', state: 'done' }, { title: 'Context managers', state: 'learning' }, { title: 'Decorators', state: 'new' }, { title: 'Metaclasses', state: 'skip' }],
  }]);
});
