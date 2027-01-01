import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';

const TEACH = path.join(import.meta.dirname, 'teach');
let home, project, roadmaps;

beforeEach(() => {
  home = mkdtempSync(path.join(tmpdir(), 'teach-test-'));
  project = path.join(home, 'shop');
  roadmaps = path.join(home, '.config', 'gh-md-editor', 'roadmaps');
  mkdirSync(project);
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

function teach(args, env = {}) {
  const run = spawnSync('/bin/sh', [TEACH, ...args], { cwd: project, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home, ...env } });
  return { code: run.status, out: run.stdout, err: run.stderr };
}
function put(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
  return file;
}
const TOP_COMMENT = '"""\nStory\n  A friendly story about a shop.\n\nGoal\n  1. Add up the prices.\n"""\n';
const node = (id, more = {}) => ({ id, title: id, kind: 'skill', order: 1, ...more });
const plan = { id: 'py', title: 'Python', version: 0, nodes: [node('py.names'), node('py.loops', { prereqs: ['py.names'] })] };
const createPlan = () => teach(['roadmap', 'create', '--file', put(path.join(home, 'new.json'), plan)]);
const edit = (version, ops) => teach(['roadmap', 'edit', 'py', '--version', String(version), '--file', put(path.join(home, 'ops.json'), ops)]);
const stored = () => JSON.parse(readFileSync(path.join(roadmaps, 'roadmap-py.json'), 'utf8'));

// `readme: true` makes an exercise from before the top comment held everything.
function exercise(name, { card = {}, rows = [], date = '20260105', readme = false } = {}) {
  const dir = path.join(project, 'tmp', date, 'teaching-exercises', name);
  if (readme) put(path.join(dir, 'README.md'), 'Entrypoint: ex.py\n\nA friendly story.\n');
  put(path.join(dir, 'ex.py'), `${readme ? '' : TOP_COMMENT}def total(prices):\n    ...\n`);
  put(path.join(dir, '.grade', 'solution.py'), `${readme ? '' : TOP_COMMENT}def total(prices):\n    return sum(prices.values())\n`);
  put(path.join(dir, '.grade', 'task.md'), 'Task');
  put(path.join(dir, '.grade', 'prompt.md'), 'Prompt');
  put(path.join(dir, '.grade', 'lesson.json'), { principle: 'One total', pattern: 'sum', difficulty: 'intro', minutes: 5, ...(readme ? {} : { entry: 'ex.py' }), ...card });
  cpSync(path.join(dir, 'ex.py'), path.join(dir, '.grade', 'starter', 'ex.py'));
  if (readme) cpSync(path.join(dir, 'README.md'), path.join(dir, '.grade', 'starter', 'README.md'));
  if (rows.length) put(path.join(dir, '.grade', 'attempts.jsonl'), rows.map((r) => JSON.stringify({ event: 'graded', ...r })).join('\n'));
  return dir;
}

test('no node gives one clear line; the runtime of VS Code is used when it is there', () => {
  const bare = put(path.join(home, 'bin', 'keep'), '') && path.join(home, 'bin');
  for (const tool of ['dirname']) writeFileSync(path.join(bare, tool), `#!/bin/sh\nexec /usr/bin/${tool} "$@"\n`, { mode: 0o755 });
  const without = teach(['help'], { PATH: bare });
  assert.equal(without.code, 127);
  assert.match(without.err, /^teach: Node\.js was not found\.[^\n]*\n$/);
  assert.equal(teach(['help'], { PATH: bare, TEACH_IDE_NODE: process.execPath }).code, 0);
});

test('an empty computer says so', () => {
  assert.equal(teach(['brief']).code, 3);
  assert.equal(teach(['search', 'loops']).code, 3);
  assert.equal(teach(['nonsense']).code, 2);
  assert.equal(teach(['brief', '--nope', 'x']).code, 2);
});

test('a roadmap edit keeps unknown fields, leaves no temp file and refuses a stale version', () => {
  assert.equal(createPlan().code, 0);
  const file = path.join(roadmaps, 'roadmap-py.json');
  const other = stored();
  put(file, { ...other, future: { a: 1 }, nodes: other.nodes.map((n) => ({ ...n, colour: 'green' })) });
  assert.equal(edit(1, [{ op: 'set', id: 'py.names', title: 'Names' }, { op: 'add', node: node('py.sum') }, { op: 'set', id: 'py.sum', 'prereqs+': ['py.loops'] }]).code, 0);
  assert.deepEqual(stored().future, { a: 1 });
  assert.equal(stored().nodes[0].colour, 'green');
  assert.deepEqual(stored().nodes[2].prereqs, ['py.loops']);
  assert.equal(stored().version, 2);
  assert.equal(edit(1, [{ op: 'remove', id: 'py.sum' }]).code, 4);
  assert.deepEqual(readdirSync(roadmaps), ['roadmap-py.json']);
});

test('a bad edit stores nothing', () => {
  createPlan();
  const before = stored();
  for (const ops of [
    [{ op: 'remove', id: 'py.names' }],
    [{ op: 'set', id: 'py.names', prereqs: ['py.loops'] }],
    [{ op: 'move', id: 'py.names', parent: 'py.names' }],
    [{ op: 'set', id: 'py.names', title: 'Changed' }, { op: 'add', node: node('py.names') }],
    [{ op: 'add', node: node('js.names') }],
    [{ op: 'tailor', id: 'py.names' }],
  ]) assert.equal(edit(1, ops).code, 2, JSON.stringify(ops));
  assert.deepEqual(stored(), before);
});

test('brief counts grader passes only', () => {
  createPlan();
  exercise('names/01-a', { card: { nodes: ['py.names'] }, rows: [{ ts: '2026-01-05T10:00:00Z', verdict: 'pass' }] });
  exercise('names/02-b', { card: { nodes: ['py.names'], difficulty: 'core' }, rows: [{ ts: '2026-01-06T10:00:00Z', verdict: 'retry' }, { ts: '2026-01-06T11:00:00Z', verdict: 'pass' }] });
  exercise('loops/01-c', { card: { nodes: ['py.loops'] }, rows: [{ ts: '2026-01-07T10:00:00Z', event: 'manual-complete', verdict: 'pass' }] });
  const { code, out } = teach(['brief']);
  assert.equal(code, 0);
  assert.match(out, /3 exercises, 2 passed/);
  assert.match(out, /first try 50% over the last 2/);
  assert.match(out, /SOLID\n {2}py\.names/);
  assert.match(out, /SUGGEST\n {2}py\.loops \[new\]/);
});

test('where names the folder, taken names and the project of an exercise', () => {
  const dir = exercise('names/01-a');
  assert.match(teach(['where', '--project', project]).out, /folder: .*\/dev\/exercises\/_home\/shop\/\d{8}\/teaching-exercises\n/);
  assert.match(teach(['where', '--project', project, '--new', 'names/01-a']).out, /taken: /);
  assert.match(teach(['where', '--project', project, '--new', 'names/02-b']).out, /free: /);
  assert.match(teach(['where', '--project', dir]).out, /project: .*\/shop\n/);
});

test('check finds a solution line in the top comment, behind the gutter or not, in each comment form', () => {
  const dir = exercise('names/01-a');
  const lesson = { principle: 'p', pattern: 'q', difficulty: 'intro', minutes: 5 };
  const forms = {
    'ex.py': (text) => `# /// script\n# dependencies = []\n# ///\n"""\n${text}"""\ndef total(prices):\n    ...\n`,
    'ex.js': (text) => `/*\n${text}*/\nconst total = 0;\n`,
    'ex.sh': (text) => `#!/bin/sh\n: <<'TASK'\n${text}TASK\ntotal=0\n`,
    'models/ex.sql': (text) => `{#\n${text}#}\nselect 0\n`,
    'ex.yaml': (text) => `${text.replace(/^/gm, '# ')}\n\ntotal: 0\n`,
  };
  for (const [entry, form] of Object.entries(forms)) {
    put(path.join(dir, '.grade', 'lesson.json'), { ...lesson, entry });
    for (const [line, leaked] of [['  Add up the prices.', false], ['      │     return sum(prices.values())', true], ['  Write return sum(prices.values()) there.', true]]) {
      for (const at of [dir, path.join(dir, '.grade', 'starter')]) put(path.join(at, entry), form(`Goal\n${line}\n`));
      const { code, out } = teach(['check', dir]);
      assert.equal(code, leaked ? 1 : 0, `${entry}: ${line}\n${out}`);
      if (leaked) assert.equal(out, `- the top comment of ${entry} shows a line of the solution: return sum(prices.values())\n`);
    }
  }
});

test('check wants an entry inside the folder and a top comment in it', () => {
  const dir = exercise('names/01-a');
  const card = { principle: 'p', pattern: 'q', difficulty: 'intro', minutes: 5 };
  const saying = (more) => { put(path.join(dir, '.grade', 'lesson.json'), { ...card, ...more }); return teach(['check', dir]).out; };
  put(path.join(dir, '..', 'outside.py'), 'x = 1\n');
  assert.match(saying({}), /entry must name the file to edit/);
  for (const entry of ['../outside.py', 'gone.py', 7]) assert.match(saying({ entry }), /entry is .+, not a file inside this folder/);
  for (const at of [dir, path.join(dir, '.grade', 'starter')]) put(path.join(at, 'ex.py'), 'def total(prices):\n    ...\n');
  assert.match(saying({ entry: 'ex.py' }), /ex\.py has no top comment/);
});

test('finish puts the solution over the file the card names', () => {
  const dir = exercise('names/01-a', { card: { entry: 'app/main.py' } });
  put(path.join(dir, 'app', 'main.py'), `${TOP_COMMENT}def total(prices):\n    ...\n`);
  put(path.join(dir, '.grade', 'check.py'), 'import sys\nsys.exit(0 if "sum(" in open("app/main.py").read() else 1)\n');
  const { code, out, err } = teach(['finish', dir]);
  assert.equal(code, 0, out + err);
});

test('check still reads an older exercise with a README, and lists what is wrong in a bad one', () => {
  const dir = exercise('names/01-a', { readme: true });
  assert.deepEqual(teach(['check', dir]), { code: 0, out: 'ok\n', err: '' });
  put(path.join(dir, 'README.md'), 'Entrypoint: ex.py\n\n    return sum(prices.values())\n');
  put(path.join(dir, '.grade', 'lesson.json'), { principle: 'p', pattern: 'q', difficulty: 'easy', minutes: 5, nodes: ['py.ghost'], introduces: 'a sentence' });
  const { code, out } = teach(['check', dir]);
  assert.equal(code, 1);
  for (const problem of [/shows a line of the solution/, /difficulty/, /py\.ghost/, /introduces must be/, /README\.md differs/]) assert.match(out, problem);
});

test('verdict adds one line, also after a torn one, and is refused during a check but not in a chat about it', () => {
  const dir = exercise('names/01-a');
  const log = put(path.join(dir, '.grade', 'attempts.jsonl'), '{"torn');
  const args = ['verdict', 'pass', '--exercise', dir, '--message', 'Nice "work"'];
  assert.equal(teach(args, { TEACH_IDE_GRADER: '1' }).code, 2);
  assert.equal(teach(args, { TEACH_IDE_GRADER: '1', TEACH_IDE_CHAT: '1' }).code, 0);
  const lines = readFileSync(log, 'utf8').trim().split('\n');
  assert.equal(lines.length, 2);
  assert.equal(JSON.parse(lines[1]).message, 'Nice "work"');
});

test('new makes the folder with the grader prompt, and refuses a taken name', () => {
  const made = teach(['new', '--project', project, '--new', 'sql/01-keys']);
  assert.equal(made.code, 0, made.err);
  const dir = /^made: (.+)$/m.exec(made.out)[1];
  assert.equal(readFileSync(path.join(dir, '.grade', 'prompt.md'), 'utf8'), readFileSync(path.join(import.meta.dirname, '..', 'grader-prompt.md'), 'utf8'));
  assert.match(made.out, /^createdAt: \d{4}-\d\d-\d\d$/m);
  assert.notEqual(teach(['new', '--project', project, '--new', 'sql/01-keys']).code, 0);
});

test('finish keeps the starting files, and wants them to fail and the solution to pass', () => {
  const dir = exercise('sql/01-sum', { readme: true });
  const checker = (word) => put(path.join(dir, '.grade', 'check.py'), `import sys\nsys.exit(0 if "${word}" in open("ex.py").read() else 1)\n`);
  checker('sum(');
  put(path.join(dir, 'snapshot', 'bank.py'), 'ROWS = [1, 2]\n');
  put(path.join(dir, 'snapshot', '__pycache__', 'bank.pyc'), 'x');
  put(path.join(dir, 'out.txt'), 'old run\n');
  const good = teach(['finish', dir]);
  assert.equal(good.code, 0, good.out + good.err);
  assert.equal(readFileSync(path.join(dir, '.grade', 'starter', 'ex.py'), 'utf8'), readFileSync(path.join(dir, 'ex.py'), 'utf8'));
  assert.deepEqual(readdirSync(path.join(dir, '.grade', 'starter')).sort(), ['README.md', 'ex.py', 'snapshot']);
  assert.deepEqual(readdirSync(path.join(dir, '.grade', 'starter', 'snapshot')), ['bank.py']);
  checker('def ');
  assert.match(teach(['finish', dir]).out, /already pass/);
  checker('never there');
  assert.match(teach(['finish', dir]).out, /solution does not pass/);
  put(path.join(dir, '.grade', 'attempts.jsonl'), '{}\n');
  assert.equal(teach(['finish', dir]).code, 2);
});

const TIME = '2026-01-08T10:00:00.000Z';
const focusOn = (items, more = {}) => put(path.join(home, '.config', 'gh-md-editor', 'map', 'focus.json'), {
  version: 1, active: 'week',
  sessions: { week: { id: 'week', title: 'This week', source: { kind: 'custom', id: null }, items, createdAt: TIME, updatedAt: TIME, endedAt: null, notes: '', notesAt: null, ...more } },
});
/** The lines of one part of the answer. */
const part = (out, title) => out.split(/\n(?=\S)/).find((text) => text.startsWith(title))?.split('\n').slice(1).filter(Boolean) ?? null;
const graded = (verdict) => ({ ts: '2026-01-05T10:00:00Z', verdict });

test('brief puts what is left of the focus session first, in the order of the session', () => {
  put(path.join(roadmaps, 'roadmap-py.json'), { ...plan, version: 1, nodes: [node('py.names'), node('py.sets'), node('py.loops')] });
  exercise('a/01-made', { card: { nodes: ['py.loops'] } });
  exercise('a/02-trying', { rows: [graded('retry')] });
  exercise('a/03-passed', { rows: [graded('pass')] });
  exercise('a/04-marked', { card: { nodes: ['py.sets'] }, rows: [{ ts: TIME, event: 'manual-complete', verdict: 'pass' }] });
  exercise('b/01-other');
  exercise('b/02-other', { rows: [graded('retry')] });
  const names = (lines) => lines?.map((line) => /[ab]\/\d\d-\w+/.exec(line)?.[0]);
  focusOn(['ex:a/04-marked', 'ex:a/03-passed', 'ex:a/02-trying', 'ex:a/01-made']);
  const { out } = teach(['brief']);
  assert.match(out, /FOCUS SESSION "This week", 1 of 4 passed, 1 marked done by hand /);
  assert.deepEqual(names(part(out, 'FOCUS SESSION')), ['a/02-trying', 'a/01-made'], 'a mark by hand is not left to do, as in gh-md-editor');
  assert.ok(out.indexOf('FOCUS SESSION') < out.indexOf('IN PROGRESS'));
  assert.deepEqual([names(part(out, 'IN PROGRESS')), names(part(out, 'NOT STARTED'))], [['b/02-other'], ['b/01-other']]);
  assert.deepEqual(part(out, 'SUGGEST').map((line) => line.trim()), [
    'py.loops [new]: py.loops', 'py.sets [new]: py.sets', 'py.names [new]: py.names (outside the focus session)',
  ]);

  focusOn(['ex:a/01-made'], { endedAt: TIME });
  assert.doesNotMatch(teach(['brief']).out, /focus session/i, 'a finished session no longer leads');
});

test('a title is a link where an editor opens it, and plain text elsewhere', () => {
  const dir = exercise("a (b)'s/01-made");
  const inEditor = teach(['brief'], { TEACH_IDE_LINK_BASE: 'vscodium://luutuankiet.teach-ide/open' }).out;
  const [, title, address] = /\[([^\]]+)\]\(([^)\s]+)\)/.exec(inEditor) ?? [];
  assert.equal(title, 'Made');
  assert.ok(address.startsWith('vscodium://luutuankiet.teach-ide/exercise?path='), address);
  assert.equal(new URL(address).searchParams.get('path'), dir);
  for (const TEACH_IDE_LINK_BASE of ['', 'not an address']) assert.doesNotMatch(teach(['brief'], { TEACH_IDE_LINK_BASE }).out, /\]\(/);
});
