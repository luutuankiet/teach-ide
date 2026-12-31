// Does a chat keep its own links and its own exercise after Claude Code moved it to its daemon?
//   node --test plugin/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RUN = join(dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'run.sh');
const MINE = 'vscode://luutuankiet.teach-ide/open';
const OTHER = 'vscodium://luutuankiet.teach-ide/open';
const base = realpathSync(mkdtempSync(join(tmpdir(), 'forks-')));
const chats = join(base, '.cache/teach-ide/chats');
const [repo, mine, other] = ['repo', 'mine', 'other'].map((name) => join(base, name));
test.after(() => rmSync(base, { recursive: true, force: true }));
for (const folder of [repo, mine, other]) mkdirSync(folder);
for (const folder of [mine, other]) writeFileSync(join(folder, 'ex.py'), 'x = 1\n');

let count = 0;
const newId = () => `${String(++count).padStart(8, '0')}-1111-4222-8333-444455556666`;
const vars = (link, exercise) => ({ TEACH_IDE_LINK_BASE: link, ...(exercise ? { TEACH_IDE_EXERCISE_DIR: exercise } : {}) });
const daemon = (id) => ({ CLAUDE_JOB_DIR: join(base, '.claude/jobs', id.slice(0, 8)) });

function hook(mode, event, env = {}) {
  const run = spawnSync('/bin/sh', [RUN, mode], { input: JSON.stringify(event), encoding: 'utf8', env: { PATH: process.env.PATH, HOME: base, ...env } });
  assert.equal(run.status, 0);
  assert.equal(run.stderr, '');
  return run.stdout ? JSON.parse(run.stdout).hookSpecificOutput : null;
}
const reply = (id, cwd, extra = {}) => ({ hook_event_name: 'MessageDisplay', session_id: id, message_id: 'm', index: 0, final: true, delta: 'see ex.py', cwd, ...extra });
const start = (id, env, cwd = repo) => hook('links', { hook_event_name: 'SessionStart', source: 'startup', session_id: id, cwd }, env);
const link = (link_, folder) => `see [ex.py](${link_}?path=${encodeURIComponent(join(folder, 'ex.py'))})`;
const shown = (event, env) => hook('links', event, env)?.displayContent ?? null;

/** A transcript derived from the given sessions, oldest first. */
function transcript(id, ...parents) {
  const path = join(base, `${id}.jsonl`);
  const record = { type: 'derived-from', v: 1, sessionId: id, sessions: parents.map((parent) => ({ type: 'claude_code_session', id: parent, via: 'fork' })) };
  const copied = JSON.stringify({ type: 'user', sessionId: parents.at(-1) }); // a fork starts with rows of its parent
  writeFileSync(path, `${copied}\n{"type":"derived-from", cut\n${JSON.stringify(record)}\n`);
  return { transcript_path: path };
}

for (const [name, leaked] of [['no variables', {}], ["another chat's variables", vars(OTHER, other)]]) {
  test(`a fork, and a fork of it, keep the links when the daemon has ${name}`, () => {
    const [parent, fork, second] = [newId(), newId(), newId()];
    assert.equal(start(parent, vars(MINE, mine)), null, 'saving says nothing');
    assert.equal(shown(reply(fork, repo, transcript(fork, parent)), { ...leaked, ...daemon(fork) }), link(MINE, mine));
    assert.equal(shown(reply(fork, repo), { ...leaked, ...daemon(fork) }), link(MINE, mine), 'known without the transcript now');
    assert.equal(shown(reply(second, repo, transcript(second, fork)), { ...leaked, ...daemon(second) }), link(MINE, mine));
  });
}

test('the nearest ancestor with saved values wins', () => {
  const [far, near, unsaved, fork] = [newId(), newId(), newId(), newId()];
  start(far, vars(OTHER, other));
  start(near, vars(MINE, mine));
  assert.equal(shown(reply(fork, repo, transcript(fork, far, near, unsaved)), daemon(fork)), link(MINE, mine));
});

test('without a derived-from row, the rows copied from the parent name it, nearest last', () => {
  const [far, near, fork] = [newId(), newId(), newId()];
  start(far, vars(OTHER, other));
  start(near, vars(MINE, mine));
  const path = join(base, `${fork}.jsonl`);
  const rows = [far, near, fork].map((id) => JSON.stringify({ type: 'assistant', sessionId: fork, session_id: id }));
  writeFileSync(path, `${rows.join('\n')}\n`);
  assert.equal(shown(reply(fork, repo, { transcript_path: path }), { ...vars(OTHER, other), ...daemon(fork) }), link(MINE, mine));
});

test("without a transcript yet, the daemon's own record of the fork names the parent", () => {
  const [parent, fork] = [newId(), newId()];
  start(parent, vars(MINE, mine));
  const job = daemon(fork).CLAUDE_JOB_DIR;
  mkdirSync(job, { recursive: true });
  writeFileSync(join(job, 'state.json'), JSON.stringify({ forkParentSessionId: parent }));
  assert.equal(shown(reply(fork, repo), { ...vars(OTHER, other), ...daemon(fork) }), link(MINE, mine));
});

test('with no saved ancestor, an exercise from the daemon counts only when the chat runs in it', () => {
  const env = (id) => ({ ...vars(MINE, other), ...daemon(id) });
  const [a, b] = [newId(), newId()];
  assert.equal(shown(reply(a, repo), env(a)), null, "another chat's exercise");
  assert.equal(shown(reply(b, other), env(b)), link(MINE, other));
  assert.ok(!existsSync(join(chats, `${a}.json`)) && !existsSync(join(chats, `${b}.json`)), 'a guess is never saved');
});

test('without CLAUDE_JOB_DIR, or with one of another session, the environment counts as before', () => {
  const [parent, fork, nested] = [newId(), newId(), newId()];
  start(parent, vars(MINE, mine));
  const saved = readFileSync(join(chats, `${parent}.json`), 'utf8');
  assert.equal(shown(reply(fork, repo, transcript(fork, parent)), vars(OTHER, other)), link(OTHER, other));
  assert.equal(shown(reply(nested, repo), { ...vars(MINE, other), ...daemon(parent) }), link(MINE, other));
  assert.ok(!existsSync(join(chats, `${nested}.json`)));
  start(parent, vars(MINE));
  start(parent, {});
  assert.equal(readFileSync(join(chats, `${parent}.json`), 'utf8'), saved, 'less never replaces more');
});

/** A fork that has its parent's values already. Returns its id. */
function knownFork(values = vars(MINE, mine)) {
  const [parent, fork] = [newId(), newId()];
  start(parent, values);
  shown(reply(fork, repo, transcript(fork, parent)), daemon(fork));
  return fork;
}
const ATTENDED = 'CLAUDE_CODE_SESSION_ATTENDED';

for (const [name, marks] of [
  ['CLAUDE_JOB_DIR is gone', () => ({})],
  ['CLAUDE_JOB_DIR is gone and nobody attends', () => ({ [ATTENDED]: '0' })],
  ['CLAUDE_JOB_DIR has another form', () => ({ CLAUDE_JOB_DIR: join(base, 'jobs/job-000001'), [ATTENDED]: '0' })],
]) {
  test(`a fork keeps the values it inherited when ${name}`, () => {
    const fork = knownFork();
    const file = join(chats, `${fork}.json`);
    const saved = readFileSync(file, 'utf8');
    const leaked = { ...vars(OTHER, other), ...marks() };
    start(fork, leaked);
    assert.equal(shown(reply(fork, repo), leaked), link(MINE, mine));
    assert.equal(readFileSync(file, 'utf8'), saved);
    assert.equal(shown(reply(fork, repo), daemon(fork)), link(MINE, mine));
  });
}

test("a fork of a chat without an exercise does not get another chat's", () => {
  const fork = knownFork(vars(MINE));
  assert.equal(shown(reply(fork, repo), vars(OTHER, other)), null);
});

test('a fork resumed in a terminal of another window takes that window, and its forks do too', () => {
  const [fork, second] = [knownFork(), newId()];
  const terminal = { ...vars(OTHER, other), [ATTENDED]: '1' };
  start(fork, terminal);
  assert.equal(shown(reply(fork, repo), terminal), link(OTHER, other));
  assert.equal(shown(reply(second, repo, transcript(second, fork)), daemon(second)), link(OTHER, other));
});

test('a chat of its own takes a new window also without that mark, but not from the daemon', () => {
  const id = newId();
  start(id, vars(MINE, mine));
  assert.equal(shown(reply(id, repo), { ...vars(OTHER, other), [ATTENDED]: '0' }), link(MINE, mine));
  assert.equal(shown(reply(id, repo), vars(OTHER, other)), link(OTHER, other));
});

test('damaged files and a folder that cannot be written leave the reply as before', () => {
  const [parent, fork] = [newId(), newId()];
  mkdirSync(chats, { recursive: true });
  for (const bad of ['', '{"base":', 'null', '{"base":7}']) {
    writeFileSync(join(chats, `${parent}.json`), bad);
    assert.equal(shown(reply(fork, other, transcript(fork, parent)), { ...vars(MINE, other), ...daemon(fork) }), link(MINE, other), bad);
  }
  writeFileSync(join(base, 'a-file'), '');
  assert.equal(shown(reply(newId(), mine), { ...vars(MINE, mine), XDG_CACHE_HOME: join(base, 'a-file') }), link(MINE, mine));
});

test('replies shown at the same time leave one whole file', async () => {
  const id = newId();
  await Promise.all(Array.from({ length: 12 }, () => new Promise((done) => {
    const run = spawn('/bin/sh', [RUN, 'links'], { env: { PATH: process.env.PATH, HOME: base, ...vars(MINE, mine) }, stdio: ['pipe', 'ignore', 'ignore'] });
    run.on('close', done);
    run.stdin.end(JSON.stringify(reply(id, repo)));
  })));
  assert.deepEqual(readdirSync(chats).filter((name) => name.startsWith(id)), [`${id}.json`]);
  assert.deepEqual(JSON.parse(readFileSync(join(chats, `${id}.json`), 'utf8')), { base: MINE, exercise: mine, inherited: false });
});

test("a fork gets neither another chat's note nor its repository", () => {
  const id = newId();
  mkdirSync(join(other, '.grade'), { recursive: true });
  writeFileSync(join(other, '.grade/root.json'), JSON.stringify({ version: 1, root: join(base, 'gone'), within: '' }));
  const event = { hook_event_name: 'SessionStart', source: 'startup', session_id: id, cwd: repo };
  const env = { ...vars(MINE, other), TEACH_IDE_CHAT_NOTE: 'about the other exercise' };
  assert.match(hook('exercise', event, env).additionalContext, /about the other exercise[^]*no longer there/);
  const fork = newId();
  assert.equal(hook('exercise', { ...event, session_id: fork }, { ...env, ...daemon(fork) }), null);
});

test("a fork does not watch another chat's exercise, and a grading chat's variable does not silence it", () => {
  const sessions = join(base, '.claude/teach-ide/pair-programming/sessions');
  const id = newId();
  const env = { ...vars(MINE, other), TEACH_IDE_PAIR: '1', TEACH_IDE_GRADER: '1', ...daemon(id) };
  const event = { session_id: id, cwd: mine };
  assert.equal(hook('pair', { ...event, hook_event_name: 'SessionStart', source: 'fork' }, env), null);
  assert.ok(!existsSync(join(sessions, `${id}.json`)));
  hook('pair', { ...event, hook_event_name: 'UserPromptSubmit', prompt: '/pair-programming on' }, env);
  assert.equal(JSON.parse(readFileSync(join(sessions, `${id}.json`), 'utf8')).root, mine);
});

test('a fork goes on watching the exercise of its chat, also when the chat runs in another folder', () => {
  const sessions = join(base, '.claude/teach-ide/pair-programming/sessions');
  const [parent, fork, unrelated] = [newId(), newId(), newId()];
  const event = (id, source) => ({ hook_event_name: 'SessionStart', source, session_id: id, cwd: repo });
  start(parent, vars(MINE, mine));
  hook('pair', event(parent, 'startup'), {});
  hook('pair', { ...event(parent), hook_event_name: 'UserPromptSubmit', prompt: '/pair-programming on' }, vars(MINE, mine));
  assert.equal(JSON.parse(readFileSync(join(sessions, `${parent}.json`), 'utf8')).root, mine);
  const leaked = { ...vars(OTHER, other), TEACH_IDE_PAIR: '1' };
  hook('pair', { ...event(fork, 'fork'), ...transcript(fork, parent) }, { ...leaked, ...daemon(fork) });
  hook('pair', { ...event(fork), hook_event_name: 'UserPromptSubmit', prompt: 'hi', ...transcript(fork, parent) }, { ...leaked, ...daemon(fork) });
  assert.equal(JSON.parse(readFileSync(join(sessions, `${fork}.json`), 'utf8')).root, mine);
  start(unrelated, vars(OTHER, other)); // its transcript only names the parent
  hook('pair', { ...event(unrelated), hook_event_name: 'UserPromptSubmit', prompt: 'hi', ...transcript(unrelated, parent) }, { ...leaked, ...daemon(unrelated) });
  assert.ok(!existsSync(join(sessions, `${unrelated}.json`)));
});

/** The daemon's record of a session, which names the one it came from before any transcript does. */
function jobRecord(id, record) {
  const job = daemon(id).CLAUDE_JOB_DIR;
  mkdirSync(job, { recursive: true });
  writeFileSync(join(job, 'state.json'), JSON.stringify(record));
}

for (const [name, key, source] of [
  ['opened with the left arrow', 'movedFromSessionId', 'fork'],
  ['forked while the daemon was starting', 'forkParentSessionId', 'startup'],
]) {
  test(`a chat ${name} keeps its links and pair programming before its transcript names a parent`, () => {
    const state = join(base, '.claude/teach-ide/pair-programming');
    const saved = (id) => JSON.parse(readFileSync(join(state, 'sessions', `${id}.json`), 'utf8'));
    const [parent, next, last] = [newId(), newId(), newId()];
    const leaked = { ...vars(OTHER, other), TEACH_IDE_PAIR: '1' };
    const event = (id, from) => ({ hook_event_name: 'SessionStart', source: from, session_id: id, cwd: repo, transcript_path: join(base, `${id}.jsonl`) });
    const prompt = (id, text) => ({ ...event(id), hook_event_name: 'UserPromptSubmit', prompt: text });
    start(parent, vars(MINE, mine));
    hook('pair', prompt(parent, '/pair-programming on'), vars(MINE, mine));
    const server = join(state, 'lsp', parent, 'fake');
    mkdirSync(server, { recursive: true });
    writeFileSync(join(server, 'state.json'), '{}');

    jobRecord(next, { [key]: parent });
    hook('pair', event(next, source), { ...leaked, ...daemon(next) });
    hook('pair', prompt(next, 'hi'), { ...leaked, ...daemon(next) });
    assert.equal(saved(next).root, mine);
    assert.ok(existsSync(server), 'the parent may still be open');
    assert.equal(shown(reply(next, repo), { ...leaked, ...daemon(next) }), link(MINE, mine));

    hook('pair', prompt(next, '/pair-programming off'), { ...leaked, ...daemon(next) });
    jobRecord(last, { [key]: next });
    hook('pair', { ...prompt(last, 'hi'), ...transcript(last, parent, next) }, { ...leaked, ...daemon(last) });
    assert.ok(!existsSync(join(state, 'sessions', `${last}.json`)), 'turned off in the chat it came from');
  });
}

for (const [name, leaked] of [['no variables', {}], ["another chat's variables", { ...vars(OTHER, other), TEACH_IDE_PAIR: '1' }]]) {
  test(`/clear in a daemon session keeps the links and the exercise when the daemon has ${name}`, () => {
    const watched = (id) => JSON.parse(readFileSync(join(base, '.claude/teach-ide/pair-programming/sessions', `${id}.json`), 'utf8')).root;
    const [parent, fork, cleared, unpaired] = [newId(), newId(), newId(), newId()];
    const env = { ...leaked, ...daemon(fork), CLAUDE_CODE_SESSION_ATTENDED: '0' }; // the job folder stays that of the fork
    const clear = (id) => hook('pair', { hook_event_name: 'SessionStart', source: 'clear', session_id: id, cwd: repo }, env);
    start(parent, vars(MINE, mine));
    hook('pair', { hook_event_name: 'UserPromptSubmit', prompt: '/pair-programming on', session_id: parent, cwd: repo }, vars(MINE, mine));
    jobRecord(fork, { forkParentSessionId: parent });
    hook('pair', { hook_event_name: 'UserPromptSubmit', prompt: 'hi', session_id: fork, cwd: repo, transcript_path: join(base, 'none.jsonl') }, env);
    clear(cleared);
    assert.equal(watched(cleared), mine);
    assert.equal(shown(reply(cleared, repo), env), link(MINE, mine));
    hook('pair', { hook_event_name: 'UserPromptSubmit', prompt: '/pair-programming off', session_id: fork, cwd: repo }, env);
    clear(unpaired);
    assert.ok(!existsSync(join(base, '.claude/teach-ide/pair-programming/sessions', `${unpaired}.json`)));
  });
}

for (const [name, event, stops] of [
  ['a fork found at its first prompt', { hook_event_name: 'UserPromptSubmit', prompt: 'hi' }, false],
  ['a resumed session', { hook_event_name: 'SessionStart', source: 'resume' }, true],
]) {
  test(`${name} ${stops ? 'stops' : 'does not stop'} the language server of the session before it`, () => {
    const state = join(base, '.claude/teach-ide/pair-programming');
    const [parent, next] = [newId(), newId()];
    const server = join(state, 'lsp', parent, 'fake');
    mkdirSync(server, { recursive: true });
    mkdirSync(join(state, 'sessions'), { recursive: true });
    writeFileSync(join(server, 'state.json'), '{}');
    spawnSync('git', ['init', '-q', repo]);
    writeFileSync(join(state, 'sessions', `${parent}.json`), JSON.stringify({ root: repo, index: join(repo, '.git/index'), since: Date.now(), head: '', ref: 'main', tree: '' }));
    hook('pair', { ...event, session_id: next, cwd: repo, ...transcript(next, parent) });
    assert.ok(existsSync(join(state, 'sessions', `${next}.json`)), 'taken over');
    assert.equal(existsSync(server), !stops);
  });
}
