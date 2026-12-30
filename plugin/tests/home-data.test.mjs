import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { homeData } from '../skills/teach-ide/scripts/home-data.mjs';
import { allExercises } from '../skills/teach-ide/scripts/learner-core.mjs';
import { addExercise, inventLearner, pass, put, session } from './invented-learner.mjs';

const KEYS = ['HOME', 'XDG_CONFIG_HOME', 'GH_MD_EDITOR_HOME'];
const before = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));
let at;

beforeEach(() => {
  at = inventLearner(mkdtempSync(path.join(tmpdir(), 'home-data-')));
  process.env.HOME = at.home;
  delete process.env.XDG_CONFIG_HOME;
  delete process.env.GH_MD_EDITOR_HOME;
});
afterEach(() => {
  rmSync(at.home, { recursive: true, force: true });
  for (const key of KEYS) if (before[key] === undefined) delete process.env[key]; else process.env[key] = before[key];
});

const inConfig = (...parts) => path.join(at.config, ...parts);
const rowOf = (data, dir) => data.exercises.find((e) => e.dir === dir);
const problemAt = (data, file) => data.problems.find((p) => p.file === file);
/** Every file and folder below `dir` with its bytes and time. */
const snapshot = (dir) => readdirSync(dir, { recursive: true }).sort().map((name) => {
  const file = path.join(dir, name);
  const info = statSync(file);
  return [name, info.mtimeMs, info.isFile() ? readFileSync(file, 'hex') : 'folder'];
});

test('exercises of every project are listed, each copy on its own, with both kinds of state', () => {
  const data = homeData([at.oven]);
  assert.deepEqual(data.problems, []);
  assert.equal(data.exercises.length, 5);
  assert.equal(data.exercises.filter((e) => e.topic === 'dough' && e.name === '01-mix-once').length, 2);
  const states = Object.entries(at.dirs).map(([key, dir]) => { const e = rowOf(data, dir); return [key, e.coreState, e.state, e.byHand]; });
  assert.deepEqual(states, [
    ['passed', 'passed', 'done', false], ['passedToo', 'passed', 'done', false], ['copy', 'made', 'new', undefined],
    ['trying', 'trying', 'attempted', undefined], ['marked', 'marked', 'done', true],
  ]);
  const { title, level, tags, tries, last, project, lesson } = rowOf(data, at.dirs.passed);
  assert.deepEqual({ title, level, tags, tries, last, project }, { title: 'Mix once', level: 'core', tags: ['python'], tries: 2, last: '2026-03-02T12:00:00.000Z', project: at.oven });
  assert.equal(lesson.principle, 'Mix once.');
  assert.equal(rowOf(data, at.dirs.marked).project, null);
  assert.equal(data.topicMeta[path.dirname(at.dirs.passed)].title, 'All about dough');
});

test('roadmap nodes keep the states of the core, and the graph gets the ones it knows', () => {
  const data = homeData([at.oven, at.shop]);
  assert.equal(data.roadmapStatus.status, 'ok');
  assert.deepEqual(data.roadmaps[0].nodes.map((n) => n.state), ['new', 'solid', 'learning', 'new', 'claimed', 'skip', 'passed']);
  assert.equal(data.progress['bakery.dough'], 'done');
  assert.equal(data.progress['bakery.till'], 'claimed');
});

test('skills, focus, map state, guesses and activity are there', () => {
  const data = homeData();
  assert.equal(data.skillSource, 'starter');
  // No project is open and the oven was never remembered: only the shop and the shared folder show.
  assert.equal(data.exercises.length, 3);
  const open = homeData([at.oven]);
  assert.deepEqual(open.skillCounts['skills.se.testing.unit-tests'], { state: 'passed', isGroup: false, passed: 1, trying: 0, made: 0 });
  assert.equal(open.focus.active, 's1');
  assert.equal(open.mapState.settings.showGuesses, true);
  assert.deepEqual(open.overrides, { version: 1, remove: [], main: {} });
  assert.equal(open.principles[0].id, 'steady-hands');
  assert.deepEqual(open.activity.map((day) => [day.tries, day.passes]), [[1, 0], [1, 1], [2, 1]]);
});

test('nothing on disk changes, and teach still remembers what it finds', () => {
  const was = snapshot(at.home);
  homeData([at.oven, at.shop]);
  assert.deepEqual(snapshot(at.home), was);
  allExercises(at.oven);
  assert.notDeepEqual(snapshot(at.home), was);
});

test('a new learner gets the starter skills, no problem, and the reason there is no roadmap', () => {
  rmSync(at.config, { recursive: true });
  rmSync(at.shared, { recursive: true });
  const data = homeData([]);
  assert.deepEqual([data.exercises, data.roadmaps, data.problems, data.activity], [[], [], [], []]);
  assert.equal(data.roadmapStatus.status, 'none');
  assert.match(data.roadmapStatus.message, /no roadmap on this computer yet/);
  assert.deepEqual(data.focus, { version: 1, sessions: {}, active: null });
  assert.ok(data.skillMap.nodes.length > 10);
});

test('every broken file is named, its text is not quoted, and the rest still shows', () => {
  const SECRET = '{ "private title';
  const broken = [
    inConfig('settings.json'), inConfig('roadmaps', 'skill-map.json'), inConfig('roadmaps', 'roadmap-torn.json'), inConfig('roadmaps', 'progress-bakery.json'),
    inConfig('map', 'focus.json'), inConfig('map', 'state.json'), inConfig('map', 'guesses.json'), inConfig('exercise-moves', 'moved.json'),
    inConfig('exercises', '0123456789abcdef.json'), path.join(at.dirs.trying, '.grade', 'lesson.json'), path.join(at.dirs.trying, '.grade', 'root.json'),
    path.join(path.dirname(at.dirs.passed), 'topic.json'), path.join(at.dirs.passed, '.grade', 'attempts.jsonl'),
  ];
  for (const file of broken) put(file, SECRET);
  const data = homeData([at.oven]);
  for (const file of broken) assert.ok(problemAt(data, file), file);
  assert.equal(data.problems.length, broken.length);
  assert.doesNotMatch(JSON.stringify(data.problems), /private title/);
  assert.equal(data.exercises.length, 5);
  assert.equal(data.roadmaps.length, 1);
  assert.equal(data.skillSource, 'starter');
  assert.match(problemAt(data, inConfig('roadmaps', 'skill-map.json')).message, /starter skill map is shown instead/);
});

test('valid JSON with the wrong content is named too', () => {
  const wrong = {
    'roadmaps/skill-map.json': { id: 'skills', title: 'Skills', nodes: [{ id: 'skills.a', title: 'A', kind: 'topic', order: 0, aliases: 3 }] },
    'roadmaps/roadmap-bakery.json': { id: 'bakery', title: 'Bakery', nodes: [
      { id: 'bakery.a', title: 'a', kind: 'topic', order: 0, parent: 'bakery.b' }, { id: 'bakery.b', title: 'b', kind: 'topic', order: 0, parent: 'bakery.a' }] },
    'map/state.json': { version: 2 },
    'map/guesses.json': { version: 1, links: [{ from: 'a', to: 'a', kind: 'in' }] },
    'map/focus.json': { version: 1, sessions: { good: session('good', []), bad: { ...session('bad', []), title: '' } }, active: 'bad' },
    'settings.json': { 'exercises.home': 'not/a/full/path' },
  };
  for (const [name, value] of Object.entries(wrong)) put(inConfig(name), value);
  put(path.join(at.dirs.trying, '.grade', 'lesson.json'), { nodes: ['bakery.heat', 7], difficulty: 'wild' });
  const data = homeData([at.oven]);
  for (const name of Object.keys(wrong)) assert.ok(problemAt(data, inConfig(name)), name);
  assert.equal(data.roadmapStatus.status, 'all-broken');
  assert.deepEqual([Object.keys(data.focus.sessions), data.focus.active], [['good'], null]);
  assert.deepEqual(rowOf(data, at.dirs.trying).lesson.nodes, ['bakery.heat']);
  assert.match(problemAt(data, path.join(at.dirs.trying, '.grade', 'lesson.json')).message, /nodes, difficulty/);
});

test('a torn line, a folder in place of a file, a gone project and a gone exercise all show', () => {
  put(path.join(at.dirs.passed, '.grade', 'attempts.jsonl'), `${JSON.stringify(pass('02'))}\n{"event":"gra`);
  rmSync(inConfig('map', 'state.json'));
  mkdirSync(inConfig('map', 'state.json'));
  rmSync(at.dirs.copy, { recursive: true });
  const gone = path.join(at.home, 'work', 'gone');
  const starterFile = path.join(at.home, 'no-starter.json');
  const data = homeData([at.oven, gone], { starterFile });
  assert.equal(rowOf(data, at.dirs.passed).tries, 1);
  assert.deepEqual(data.problems.map((p) => p.code).sort(), ['no-project', 'no-starter', 'torn-lines', 'unreadable']);
  assert.deepEqual(data.missing, [at.dirs.copy]);
  assert.equal(data.skillMap, null);
});

test('the learner\'s own skill map is used, with what was ticked off in it', () => {
  put(inConfig('roadmaps', 'skill-map.json'), { id: 'skills', title: 'Skills', nodes: [{ id: 'skills.oven', title: 'Oven', kind: 'milestone', order: 0, aliases: ['oven'] }] });
  put(inConfig('roadmaps', 'progress-skills.json'), { 'skills.oven': { state: 'done', source: 'manual' } });
  const data = homeData();
  assert.deepEqual([data.skillSource, data.skillCounts['skills.oven'].state, data.progress['skills.oven']], ['own', 'claimed', 'claimed']);
});

test('an exercise in two open folders, one inside the other, is listed once', () => {
  addExercise(at.oven, 'dough/03-fold');
  assert.equal(homeData([path.dirname(at.oven), at.oven]).exercises.length, 6);
});
