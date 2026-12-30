// Does an exercise chat get its repository's instructions and the extension's note, and nothing else?
//   node --test plugin/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'exercise-context.mjs');
const CAP = 10_000; // characters Claude Code accepts from one hook string
const REMOTE = 'https://example.com/acme/proj.git';
const REPO_FILES = {
  'CLAUDE.md': '@AGENTS.md\nMARK_ROOT, mail me@example.com, see `@docs/in-code.md`\n'
    + '```\n@docs/in-fence.md\n```\n@../secret.md and @docs/more.md.\n',
  'AGENTS.md': 'MARK_AGENTS\n@CLAUDE.md\n',
  'CLAUDE.local.md': 'MARK_LOCAL\n',
  'docs/more.md': 'MARK_MORE\n',
  'docs/in-code.md': 'MARK_IN_CODE\n',
  'docs/in-fence.md': 'MARK_IN_FENCE\n',
  'jobs/sync/CLAUDE.md': 'MARK_PROJECT\n',
  'jobs/CLAUDE.local.md': 'MARK_MIDDLE\n',
  '.claude/rules/deep/plain.md': '---\nnote: MARK_HEADER\n---\nMARK_RULE\n@../../../docs/ruled.md\n',
  '.claude/rules/scoped.md': '---\npaths:\n  - "src/**"\n---\nMARK_SCOPED\n',
  'docs/ruled.md': 'MARK_RULED\n',
};

const base = realpathSync(mkdtempSync(join(tmpdir(), 'exercise-context-')));
const repo = join(base, 'work', 'my proj');
const slug = 'teaching-exercises/alerts/01-shout';
const exercise = join(base, 'exercises/proj/20260102', slug);
const insideRepo = join(repo, 'tmp/20260102', slug);
const rootFile = join(exercise, '.grade/root.json');
const envFile = join(base, 'env.sh');
const goodRoot = { version: 1, root: repo, within: 'jobs/sync', remote: REMOTE };
test.after(() => rmSync(base, { recursive: true, force: true }));

function write(path, body) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, typeof body === 'string' ? body : JSON.stringify(body));
}

write(join(base, 'CLAUDE.md'), 'MARK_SHARED\n');
write(join(base, 'work/CLAUDE.md'), 'MARK_PARENT\n@note.md\n');
write(join(base, 'work/note.md'), 'MARK_NOTE\n');
write(join(base, 'work/secret.md'), 'MARK_OUTSIDE\n');
for (const [name, body] of Object.entries(REPO_FILES)) write(join(repo, name), body);
execFileSync('git', ['init', '-q', repo]);
execFileSync('git', ['-C', repo, 'remote', 'add', 'origin', REMOTE]);
for (const top of [exercise, insideRepo]) {
  write(join(top, 'snapshot/x.py'), '');
  write(join(top, '.grade/root.json'), goodRoot);
}

/** The text a chat about `folder` starts with, or '' when the hook prints nothing. */
function start(folder, { cwd = folder || base, source = 'startup', note, raw, env = {} } = {}) {
  const all = { ...process.env, HOME: join(base, 'home'), ...env };
  for (const name of ['CLAUDE_CONFIG_DIR', 'CLAUDE_ENV_FILE', 'TEACH_IDE_EXERCISE_DIR', 'TEACH_IDE_CHAT_NOTE']) {
    if (!(name in env)) delete all[name];
  }
  if (folder) all.TEACH_IDE_EXERCISE_DIR = folder;
  if (note) all.TEACH_IDE_CHAT_NOTE = note;
  const input = raw ?? JSON.stringify({ hook_event_name: 'SessionStart', source, session_id: 's', cwd });
  const run = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', cwd: '/', env: all });
  assert.equal(run.status, 0);
  assert.equal(run.stderr, '');
  return run.stdout ? JSON.parse(run.stdout).hookSpecificOutput.additionalContext : '';
}

const countOf = (text, marks) => marks.map((mark) => text.split(mark).length - 1);
const ONCE = ['MARK_ROOT', 'MARK_AGENTS', 'MARK_MORE', 'MARK_LOCAL', 'MARK_PROJECT', 'MARK_RULE\n', 'MARK_RULED', 'MARK_MIDDLE', 'MARK_PARENT', 'MARK_NOTE'];
const NEVER = ['MARK_SCOPED', 'MARK_HEADER', 'MARK_SHARED', 'MARK_IN_CODE', 'MARK_IN_FENCE', 'MARK_OUTSIDE'];

test('names the repository, the project and the command that loads the skills', () => {
  const text = start(exercise);
  assert.ok(text.includes(`Repo: ${repo}\nProject: ${repo}/jobs/sync\n`));
  assert.ok(text.includes(`claude '--add-dir=${repo}' '--add-dir=${repo}/jobs/sync'`));
});

test('gives each instruction file once, and none that Claude Code would not load', () => {
  const text = start(exercise);
  assert.deepEqual(countOf(text, ONCE), ONCE.map(() => 1));
  assert.deepEqual(countOf(text, NEVER), NEVER.map(() => 0));
});

test('the exercise comes from the environment, not from the folder the chat runs in', () => {
  assert.equal(start(exercise, { cwd: join(exercise, 'snapshot') }), start(exercise));
  assert.equal(start(null, { cwd: exercise }), '');
});

test('silent when Claude Code reads the files itself', () => {
  assert.equal(start(insideRepo), '', 'exercise inside its repository');
  assert.equal(start(exercise, { cwd: repo }), '', 'chat running in the repository');
  assert.equal(start(exercise, { cwd: join(repo, 'jobs') }), '', 'chat running below it');
});

test('long instructions stay under the cap, and what was cut is named', () => {
  write(join(repo, 'AGENTS.md'), `MARK_AGENTS ${'\u{1F600} word '.repeat(4000)}`);
  const text = start(exercise, { note: `MARK_FIRST ${'n'.repeat(3000)}` });
  write(join(repo, 'AGENTS.md'), REPO_FILES['AGENTS.md']);
  assert.ok(text.length <= CAP, `${text.length} characters`);
  assert.ok(text.startsWith('MARK_FIRST') && text.includes('MARK_AGENTS') && text.includes('--add-dir='));
  assert.match(text.split('\n').at(-1), /^Cut for length.*AGENTS\.md/);
});

test('the note comes first, in a new or resumed chat, with or without an exercise', () => {
  const text = start(exercise, { note: 'MARK_FIRST' });
  assert.equal(text, `MARK_FIRST\n\n${start(exercise)}`);
  assert.equal(start(null, { note: 'MARK_FIRST' }), 'MARK_FIRST');
  assert.equal(start(exercise, { note: 'MARK_FIRST', source: 'resume' }), text);
  for (const source of ['clear', 'compact']) {
    assert.equal(start(exercise, { note: 'MARK_FIRST', source }), start(exercise), source);
  }
});

test('a note too long on its own is cut, and says so', () => {
  const text = start(exercise, { note: 'n'.repeat(20_000) });
  assert.ok(text.length <= CAP);
  assert.match(text, /The rest of this note was cut for length\./);
});

test("the note is kept out of the agent's own shells", () => {
  start(null, { note: 'x', env: { CLAUDE_ENV_FILE: envFile } });
  assert.equal(readFileSync(envFile, 'utf8'), 'unset TEACH_IDE_CHAT_NOTE\n');
  rmSync(envFile);
  start(exercise, { env: { CLAUDE_ENV_FILE: envFile } });
  assert.ok(!existsSync(envFile), 'nothing written without a note');
});

test("AGENTS.md counts only without any CLAUDE file, and the person's own files are not repeated", () => {
  const plain = join(base, 'plain/work/proj');
  const alone = join(base, 'plain/exercises/proj', slug);
  write(join(plain, 'AGENTS.md'), 'MARK_ONLY_AGENTS\n');
  write(join(alone, '.grade/root.json'), { version: 1, root: plain, within: '', remote: '' });
  assert.ok(!start(alone).includes('MARK_ONLY_AGENTS'), 'a parent folder has CLAUDE.md');
  renameSync(join(base, 'CLAUDE.md'), join(base, 'aside.md'));
  write(join(base, 'plain/work/.claude/CLAUDE.md'), 'MARK_USER\n');
  const text = start(alone, { env: { CLAUDE_CONFIG_DIR: join(base, 'plain/work/.claude') } });
  renameSync(join(base, 'aside.md'), join(base, 'CLAUDE.md'));
  assert.deepEqual(countOf(text, ['MARK_ONLY_AGENTS', 'MARK_USER']), [1, 0]);
});

test('a renamed repository is found by its remote, and a missing one is said', () => {
  const renamed = join(base, 'work/renamed');
  renameSync(repo, renamed);
  const found = start(exercise);
  write(rootFile, { ...goodRoot, remote: 'https://example.com/acme/gone.git' });
  const gone = start(exercise);
  renameSync(renamed, repo);
  write(rootFile, goodRoot);
  assert.ok(found.includes(`Repo: ${renamed}\n`));
  assert.match(gone, /no longer there/);
  assert.ok(!gone.includes('--add-dir'));
});

test('a broken, unknown or missing root file adds nothing, and the note still arrives', () => {
  const bodies = ['{broken', '[1]', { ...goodRoot, version: 2 }, { ...goodRoot, root: '' }];
  for (const body of bodies) {
    write(rootFile, body);
    assert.equal(start(exercise), '', JSON.stringify(body));
    assert.equal(start(exercise, { note: 'MARK_FIRST' }), 'MARK_FIRST');
  }
  rmSync(rootFile);
  assert.equal(start(exercise), '');
  write(rootFile, goodRoot);
  assert.equal(start(join(base, 'nope')), '', 'missing exercise');
  assert.equal(start(exercise, { raw: 'not json' }), '', 'broken event');
});
