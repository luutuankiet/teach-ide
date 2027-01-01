import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';

const TEACH = path.join(import.meta.dirname, '../skills/teach-ide/scripts/teach.mjs');
let home, shop, blog, config;

beforeEach(() => {
  home = realpathSync(mkdtempSync(path.join(tmpdir(), 'learner-core-')));
  shop = path.join(home, 'work', 'shop');
  blog = path.join(home, 'work', 'blog');
  config = path.join(home, '.config', 'gh-md-editor');
  for (const dir of [shop, blog]) mkdirSync(dir, { recursive: true });
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

function teach(args, cwd = shop) {
  const run = spawnSync(process.execPath, [TEACH, ...args], { cwd, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home } });
  return { code: run.status, out: run.stdout, err: run.stderr };
}
function put(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
}
let count = 0;
/** A row as both programs write it. */
const row = (event, more, day) => ({ ts: `2026-01-${day}T10:00:00.000Z`, eid: `row-${++count}`, event, message: 'text', session_id: null, ...more });
const graded = (verdict, day) => row('graded', { verdict }, day);
function exercise(project, name, card = {}, rows = []) {
  const dir = path.join(project, 'tmp', '20260101', 'teaching-exercises', name);
  put(path.join(dir, '.grade', 'lesson.json'), { principle: 'p', pattern: `pattern of ${name}`, difficulty: 'core', ...card });
  if (rows.length) put(path.join(dir, '.grade', 'attempts.jsonl'), rows.map((r) => `${JSON.stringify(r)}\n`).join(''));
  return dir;
}
const recordOf = (dir) => path.join(config, 'exercises', `${createHash('sha256').update(dir).digest('hex').slice(0, 16)}.json`);

test('an exercise graded in one project shows in the brief of another', () => {
  const dir = exercise(blog, 'loops/01-sum');
  assert.equal(teach(['verdict', 'pass', '--exercise', dir, '--message', 'good'], blog).code, 0);
  assert.deepEqual(JSON.parse(readFileSync(recordOf(dir), 'utf8')), { version: 1, path: dir, openFiles: [] });
  assert.match(teach(['brief']).out, /1 exercises, 1 passed[^]*PASSED\n {2}Sum loops\/01-sum \(core, passed 20/);
});

test('a brief remembers what the editor graded, and teach new what it made', () => {
  exercise(blog, 'loops/01-sum', {}, [graded('pass', '02')]);
  teach(['brief'], blog);
  teach(['new', '--project', blog, '--new', 'loops/02-made'], blog);
  const { out } = teach(['brief']);
  assert.match(out, /2 exercises, 1 passed/);
  assert.match(out, /NOT STARTED[^\n]*\n {2}Made loops\/02-made/);
});

test('an existing record keeps its open files, and writers at once leave whole files', async () => {
  const kept = exercise(blog, 'loops/01-sum');
  const record = { version: 1, path: kept, lastOpenedAt: '2026-01-01T00:00:00.000Z', openFiles: ['ex.py'] };
  put(recordOf(kept), record);
  for (let n = 2; n < 10; n++) exercise(blog, `loops/0${n}-more`);
  const { spawn } = await import('node:child_process');
  await Promise.all(Array.from({ length: 6 }, () => new Promise((done) => {
    spawn(process.execPath, [TEACH, 'brief'], { cwd: blog, env: { PATH: process.env.PATH, HOME: home } }).on('close', done);
  })));
  assert.deepEqual(JSON.parse(readFileSync(recordOf(kept), 'utf8')), record);
  const names = readdirSync(path.join(config, 'exercises'));
  assert.equal(names.length, 9);
  for (const name of names) assert.equal(JSON.parse(readFileSync(path.join(config, 'exercises', name), 'utf8')).version, 1);
});

test('a deleted folder is left out, a moved one is followed, and the records stay', () => {
  const gone = exercise(blog, 'loops/01-gone');
  const old = exercise(blog, 'loops/02-old', {}, [graded('pass', '02')]);
  teach(['brief'], blog);
  rmSync(gone, { recursive: true });
  const now = path.join(home, 'elsewhere', 'teaching-exercises', 'loops', '02-old');
  mkdirSync(path.dirname(now), { recursive: true });
  renameSync(old, now);
  assert.equal(teach(['brief']).code, 3);
  put(path.join(config, 'exercise-moves', 'moved.json'), { version: 1, moved: { [old]: { path: now } } });
  assert.match(teach(['brief']).out, /1 exercises, 1 passed/);
  assert.equal(readdirSync(path.join(config, 'exercises')).length, 2);
});

test('each exercise has one clear state', () => {
  exercise(shop, 'a/01-made');
  exercise(shop, 'a/02-trying', {}, [graded('retry', '02'), graded('retry', '04')]);
  exercise(shop, 'a/03-passed', {}, [graded('retry', '02'), graded('pass', '03'), graded('retry', '05')]);
  exercise(shop, 'a/04-marked', {}, [row('manual-complete', { verdict: 'pass' }, '02')]);
  exercise(shop, 'a/05-reopened', {}, [row('manual-complete', { verdict: 'pass' }, '02'), row('reopened', {}, '03')]);
  const twice = graded('retry', '06');
  exercise(shop, 'a/06-twice', {}, [twice, twice]);
  exercise(shop, 'a/07-no-time', {}, [{ event: 'graded', verdict: 'pass' }]);
  const { out } = teach(['search', 'pattern']);
  assert.match(out, /01-made \(core, not started\)/);
  assert.match(out, /02-trying \(core, 2 tries, no pass, last 2026-01-04\)/);
  assert.match(out, /03-passed \(core, passed 2026-01-03\)/);
  assert.match(out, /04-marked \(core, marked done by hand, no pass\)/);
  assert.match(out, /05-reopened \(core, not started\)/);
  assert.match(out, /06-twice \(core, 1 try, no pass, last 2026-01-06\)/);
  assert.match(out, /07-no-time \(core, passed on an unknown day\)/);
  const brief = teach(['brief']).out;
  assert.match(brief, /IN PROGRESS[^\n]*\n {2}Twice a\/06-twice[^\n]*\n {2}Trying a\/02-trying/);
  assert.match(brief, /NOT STARTED[^\n]*\n {2}(Made|Reopened) a\/0[15]/);
});

test('the skills list counts exercises with no roadmap', () => {
  assert.match(teach(['brief', '--skills']).out, /^SKILLS, 0 of \d+ with a pass\n[^]*de\.sql\.joins: Joins/);
  exercise(shop, 'a/01-one', { skills: ['de.sql.joins'] }, [graded('pass', '02')]);
  exercise(blog, 'a/02-two', { skills: ['de.sql.joins'] }, [graded('pass', '03')]);
  exercise(blog, 'a/03-three', { skills: ['de.sql.joins'] }, [graded('retry', '03')]);
  teach(['brief'], blog);
  const { out } = teach(['brief', '--skills', '--topic', 'joins']);
  assert.match(out, /^SKILLS, 1 of \d+ with a pass\n {2}de\.sql\.joins \[solid\] 2 passed, 1 in progress: Joins/);
});

test("the learner's own skill list wins over the starter", () => {
  put(path.join(config, 'roadmaps', 'skill-map.json'), { id: 'skills', title: 'Mine', version: 2, nodes: [{ id: 'skills.knots', title: 'Knots', order: 0, aliases: ['knots'] }] });
  assert.equal(teach(['brief', '--skills']).out, 'SKILLS, 0 of 1 with a pass\n  knots: Knots\n');
});

test('brief --node shows the evidence for one topic or skill', () => {
  const nodes = [{ id: 'py.names', title: 'Names', kind: 'skill', order: 1 }, { id: 'py.loops', title: 'Loops', kind: 'skill', order: 2, prereqs: ['py.names'] }];
  put(path.join(config, 'roadmaps', 'roadmap-py.json'), { id: 'py', title: 'Python', version: 1, nodes });
  exercise(shop, 'a/01-one', { nodes: ['py.loops'] }, [graded('retry', '02'), graded('pass', '03'), graded('pass', '09')]);
  exercise(shop, 'a/02-two', { nodes: ['py.loops'], skills: ['de.sql.joins'] }, [graded('retry', '04')]);
  exercise(shop, 'a/03-other', { nodes: ['py.names'] });
  const { out } = teach(['brief', '--node', 'py.loops']);
  assert.match(out, /^py\.loops \[passed\]: Loops\n2 exercises, 4 tries, 1 passed\nEXERCISES\n/);
  assert.match(out, /a\/01-one \(core, 3 tries, passed 2026-01-03, 2026-01-09\)/);
  assert.match(out, /a\/02-two \(core, 1 try, no pass, last 2026-01-04\)/);
  assert.match(out, /PREREQUISITES\n {2}py\.names \[new\]: Names\n$/);
  assert.match(teach(['brief', '--node', 'de.sql.joins']).out, /^skills\.de\.sql\.joins \[learning\]: Joins\n1 exercises/);
  assert.equal(teach(['brief', '--node', 'py.nothing']).code, 2);
});

// gh-md-editor reports the same states, passes and aim for these exercises.
test('topic states, skill counts and aim agree with gh-md-editor', () => {
  const nodes = ['names', 'loops', 'dicts', 'sets'].map((n, order) => ({ id: `py.${n}`, title: n, kind: 'skill', order }));
  put(path.join(config, 'roadmaps', 'roadmap-py.json'), { id: 'py', title: 'Python', version: 1, nodes });
  exercise(shop, 'a/01-made', { nodes: ['py.dicts'] });
  exercise(shop, 'a/02-first-try', { nodes: ['py.loops'], skills: ['de.sql.joins'] }, [graded('pass', '02')]);
  exercise(shop, 'a/03-trying', { nodes: ['py.dicts'], skills: ['de.sql.joins'] }, [graded('retry', '03'), graded('retry', '04')]);
  exercise(blog, 'a/04-later', { nodes: ['py.loops'], skills: ['de.modeling.grain', 'de.sql.joins'] }, [graded('retry', '05'), graded('pass', '06')]);
  exercise(blog, 'a/05-by-hand', { nodes: ['py.names'], skills: ['de.modeling.grain'] }, [row('manual-complete', { verdict: 'pass' }, '07')]);
  exercise(blog, 'a/06-intro', { nodes: ['py.sets'], difficulty: 'intro' }, [graded('pass', '08')]);
  teach(['brief'], blog);
  const { out } = teach(['brief']);
  assert.match(out, /^6 exercises, 3 passed; roadmaps: py\nPACE first try 50% over the last 4\naim: intro\n/);
  assert.match(out, /IDS\n {2}py\.names \[new\]: names\n {2}py\.loops \[solid\]: loops\n {2}py\.dicts \[learning\]: dicts\n {2}py\.sets \[passed\]: sets\n$/);
  const skills = teach(['brief', '--skills']).out;
  assert.match(skills, /de\.sql\.joins \[solid\] 2 passed, 1 in progress: Joins/);
  assert.match(skills, /de\.modeling\.grain \[passed\] 1 passed: Grain/);
});

test('teach check names a skill that is not on the list', () => {
  const dir = exercise(shop, 'a/01-one', { minutes: 5, skills: ['de.sql.joins', 'no.such-skill'] });
  assert.match(teach(['check', dir]).out, /skills must be at most 4 ids/);
  exercise(shop, 'a/01-one', { minutes: 5, skills: ['de.sql.joins'] });
  assert.doesNotMatch(teach(['check', dir]).out, /skills/);
});
