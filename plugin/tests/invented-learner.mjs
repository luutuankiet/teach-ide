// An invented learner on disk, for any test or picture of the exercise home. Two projects, the
// shared folder, one roadmap, a focus session, map corrections and guesses.
import { createHash } from 'node:crypto';
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export function put(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
}
export const recordOf = (config, dir) => path.join(config, 'exercises', `${createHash('sha256').update(dir).digest('hex').slice(0, 16)}.json`);

let count = 0;
const row = (event, day, more = {}) => ({ ts: `2026-03-${day}T12:00:00.000Z`, eid: `row-${++count}`, event, ...more });
export const pass = (day) => row('graded', day, { verdict: 'pass' });
export const fail = (day) => row('graded', day, { verdict: 'fail' });

/** Makes `<holder>/teaching-exercises/<name>` and gives its folder. */
export function addExercise(holder, name, card = {}, rows = []) {
  const dir = path.join(holder, 'teaching-exercises', name);
  put(path.join(dir, 'README.md'), 'Entrypoint: ex.py\n');
  put(path.join(dir, '.grade', 'lesson.json'), { difficulty: 'core', ...card });
  if (rows.length) put(path.join(dir, '.grade', 'attempts.jsonl'), rows.map((r) => `${JSON.stringify(r)}\n`).join(''));
  return dir;
}

const node = (id, order, more = {}) => ({ id: `bakery.${id}`, title: id, kind: 'topic', order, ...more });
const TIME = '2026-03-01T12:00:00.000Z';
export const session = (id, items) => ({ id, title: 'Morning practice', source: { kind: 'custom', id: null }, items, createdAt: TIME, updatedAt: TIME, endedAt: null, notes: '', notesAt: null });

/** Fills `home`, an empty folder used as HOME, and gives the places in it. */
export function inventLearner(home) {
  const root = realpathSync(home);
  const at = { home: root, config: path.join(root, '.config', 'gh-md-editor'), oven: path.join(root, 'work', 'oven'), shop: path.join(root, 'work', 'shop'), shared: path.join(root, 'dev', 'exercises') };
  const inOven = path.join(at.oven, 'tmp', '20260301');
  const inShop = path.join(at.shop, 'tmp', '20260302');
  at.dirs = {
    passed: addExercise(inOven, 'dough/01-mix-once', { nodes: ['bakery.dough'], tags: ['python'], principle: 'Mix once.' }, [fail('01'), pass('02')]),
    passedToo: addExercise(inOven, 'dough/02-rest-first', { nodes: ['bakery.dough'], skills: ['se.testing.unit-tests'] }, [pass('03')]),
    copy: addExercise(inShop, 'dough/01-mix-once', { nodes: ['bakery.dough'] }),
    trying: addExercise(inShop, 'heat/01-warm-up', { nodes: ['bakery.heat'], difficulty: 'intro' }, [fail('03')]),
    marked: addExercise(at.shared, 'crust/01-score', { nodes: ['bakery.crust'], difficulty: 'stretch' }, [row('manual-complete', '04')]),
  };
  put(path.join(inOven, 'teaching-exercises', 'dough', 'topic.json'), { title: 'All about dough', nodes: ['bakery.dough'] });
  // The shop is known from its records, as it is not an open project.
  for (const dir of [at.dirs.copy, at.dirs.trying]) put(recordOf(at.config, dir), { version: 1, path: dir, openFiles: [] });
  put(path.join(at.config, 'roadmaps', 'roadmap-bakery.json'), { id: 'bakery', title: 'Bakery', version: 1, nodes: [
    node('basics', 0, { kind: 'milestone' }), node('dough', 0, { parent: 'bakery.basics' }), node('heat', 1, { parent: 'bakery.basics', prereqs: ['bakery.dough'] }),
    node('crust', 2, { parent: 'bakery.basics' }), node('till', 3, { parent: 'bakery.basics' }), node('sales', 4, { parent: 'bakery.basics' }),
    node('taste', 5, { parent: 'bakery.dough', kind: 'skill', aliases: ['se.testing.unit-tests'] }),
  ] });
  put(path.join(at.config, 'roadmaps', 'progress-bakery.json'), {
    'bakery.till': { state: 'done', source: 'manual', at: TIME }, 'bakery.sales': { state: 'skip', source: 'manual', at: TIME },
  });
  put(path.join(at.config, 'map', 'focus.json'), { version: 1, sessions: { s1: session('s1', ['ex:heat/01-warm-up']) }, active: 's1' });
  put(path.join(at.config, 'map', 'state.json'), { version: 1, pins: {}, settings: { showGuesses: true }, overrides: { version: 1, remove: [], main: {} } });
  put(path.join(at.config, 'map', 'guesses.json'), {
    version: 1, links: [{ from: 'ex:crust/01-score', to: 'principle:steady-hands', kind: 'shows', confidence: 'high', reason: 'It is about care.' }],
    principles: [{ id: 'steady-hands', title: 'Steady hands' }],
  });
  return at;
}
