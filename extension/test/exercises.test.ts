import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { appendAttempt, deleteTranscript, entrypoint, findExercises, readExercise, readRoadmaps, summarise, transcripts } from '../src/exercises.ts';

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
