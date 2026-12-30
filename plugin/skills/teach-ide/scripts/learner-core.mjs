// What the learner has made, tried and passed, in every project. Data only: nothing here prints or
// exits, so the command line and a later screen can share it.
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, linkSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { configHome } from '../../../hooks/exercise-root.mjs';
import { SET, SKIP, homeFolder, ignoredFolders, readSettings, under } from './exercise-place.mjs';

export { SET, configHome };
export const LEVELS = ['intro', 'core', 'stretch'];
// The shared folder repeats each project's path, so it is read deeper than a project.
const PROJECT_DEPTH = 8;
const HOME_DEPTH = 13;

export const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
export const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };
export const readText = (p) => { try { return readFileSync(p, 'utf8'); } catch { return null; } };
export const entries = (p) => { try { return readdirSync(p, { withFileTypes: true }); } catch { return []; } };
/** The object in a JSON file, or null when it is missing or broken. */
const readObject = (file) => {
  try { const value = JSON.parse(readText(file)); return isObject(value) ? value : null; } catch { return null; }
};

// ---------- where the exercises are ----------

/** Every teaching-exercises folder below `start`. */
function setsBelow(start, depth) {
  if (path.basename(start) === SET) return [start];
  if (depth === 0) return [];
  return entries(start).filter((e) => e.isDirectory() && !SKIP.has(e.name)).flatMap((e) => setsBelow(path.join(start, e.name), depth - 1));
}
const exercisesBelow = (start, depth) => setsBelow(start, depth).flatMap((set) => entries(set).filter((t) => t.isDirectory())
  .flatMap((topic) => entries(path.join(set, topic.name)).filter((e) => e.isDirectory()).map((e) => path.join(set, topic.name, e.name))));

// One record per exercise, in gh-md-editor's format: its name comes from the exercise's real path.
const recordDir = () => path.join(configHome(), 'exercises');
const recordFile = (real) => path.join(recordDir(), `${createHash('sha256').update(real).digest('hex').slice(0, 16)}.json`);

/**
 * Remembers an exercise, so that it is found from every project. A record that exists is never
 * replaced: gh-md-editor keeps the learner's open files in it. Not being able to write is no error.
 */
export function remember(dir) {
  let temp;
  try {
    const real = realpathSync(dir);
    const file = recordFile(real);
    if (existsSync(file)) return;
    mkdirSync(recordDir(), { recursive: true });
    temp = `${file}.${process.pid}.${randomUUID()}.tmp`;
    writeFileSync(temp, `${JSON.stringify({ version: 1, path: real, openFiles: [] }, null, 2)}\n`);
    linkSync(temp, file); // fails when another program made the record meanwhile
  } catch { /* the exercise still works, it is only not remembered */ } finally { if (temp) rmSync(temp, { force: true }); }
}

/** The remembered folders. One that is gone is left out, but its record stays: a disk may be unplugged. */
function rememberedExercises() {
  const moves = readObject(path.join(configHome(), 'exercise-moves', 'moved.json'));
  const moved = moves?.version === 1 && isObject(moves.moved) ? moves.moved : {};
  const nowAt = (dir) => {
    let at = dir;
    for (let hop = 0; hop < 4 && !isDir(at); hop++) {
      const to = moved[at];
      if (!isObject(to) || to.deleted || typeof to.path !== 'string') break;
      at = to.path;
    }
    return at;
  };
  return entries(recordDir()).filter((e) => /^[0-9a-f]{16}\.json$/.test(e.name))
    .map((e) => readObject(path.join(recordDir(), e.name))?.path)
    .filter((p) => typeof p === 'string' && path.isAbsolute(p)).map(nowAt);
}

/** Every exercise of the learner: this project's, the shared folder's and the remembered ones, without the ignored folders. */
export function allExercises(project) {
  const { settings } = readSettings();
  const home = homeFolder(settings);
  const ignored = ignoredFolders(settings);
  const realOf = (dirs) => dirs.filter((d) => isDir(path.join(d, '.grade'))).map((d) => realpathSync(d))
    .filter((d) => !ignored.some((folder) => under(d, folder)));
  const found = realOf([...exercisesBelow(project, PROJECT_DEPTH), ...(home ? exercisesBelow(home, HOME_DEPTH) : [])]);
  found.forEach(remember); // also catches those made or graded outside this command
  return [...new Set([...found, ...realOf(rememberedExercises())])].map(readExercise);
}

// ---------- one exercise ----------

/** The rows of an attempts log. A torn line and a row delivered twice are left out. */
function attemptsOf(text) {
  const seen = new Set();
  const rows = text.split('\n').flatMap((line) => {
    let row;
    try { row = JSON.parse(line); } catch { return []; }
    if (!isObject(row) || (row.eid && seen.has(row.eid))) return [];
    seen.add(row.eid);
    return [row];
  });
  const reopened = rows.findLastIndex((r) => r.event === 'reopened');
  return rows.filter((r, i) => !(r.event === 'manual-complete' && i < reopened));
}

/**
 * One exercise and its state: `made` (never graded), `trying` (graded, no pass), `passed` (by the
 * grader) or `marked` (the learner ticked it off; no proof).
 */
export function readExercise(dir) {
  const card = readObject(path.join(dir, '.grade', 'lesson.json')) ?? {};
  const rows = attemptsOf(readText(path.join(dir, '.grade', 'attempts.jsonl')) ?? '');
  const isDated = (r) => typeof r.ts === 'string' && Number.isFinite(Date.parse(r.ts));
  const graded = rows.filter((r) => r.event === 'graded').sort((a, b) => String(a.ts ?? '').localeCompare(String(b.ts ?? '')));
  const passed = graded.filter((r) => r.verdict === 'pass');
  const marked = rows.some((r) => r.event === 'manual-complete');
  return {
    dir, card, tries: graded.length,
    state: passed.length ? 'passed' : marked ? 'marked' : graded.length ? 'trying' : 'made',
    passes: passed.filter(isDated).map((r) => r.ts),
    name: path.relative(path.resolve(dir, '../..'), dir),
    level: LEVELS.includes(card.difficulty) ? card.difficulty : 'core',
    firstTry: graded[0]?.verdict === 'pass',
    last: graded.filter(isDated).at(-1)?.ts ?? '',
  };
}

// ---------- what the exercises prove ----------

/** Mastered: 2 exercises passed, on 2 days, one of them above intro. */
const isSolid = (list) => {
  const passed = list.filter((e) => e.passes.length);
  return passed.length >= 2 && new Set(passed.map((e) => e.passes[0].slice(0, 10))).size >= 2 && passed.some((e) => e.level !== 'intro');
};

/** First-try rate over the last 6 graded exercises, and the level it asks for next. */
export function pace(exercises) {
  const recent = exercises.filter((e) => e.tries).sort((a, b) => b.last.localeCompare(a.last)).slice(0, 6);
  const rate = recent.length ? recent.filter((e) => e.firstTry).length / recent.length : 0;
  const shift = recent.length < 4 ? 0 : rate > 0.85 ? 1 : rate < 0.7 ? -1 : 0;
  return { recent: recent.length, rate: Math.round(rate * 100), aim: recent.length ? LEVELS[1 + shift] : 'intro' };
}

/** The exercises that name a topic, by its id or by a skill it stands for. */
export const exercisesFor = (node, exercises) => exercises.filter((e) => [e.card.nodes ?? []].flat().includes(node.id)
  || [e.card.skills ?? []].flat().some((s) => (node.aliases ?? []).includes(s)));

/** Each node of a roadmap with its state: solid, passed, learning, new, claimed or skip. */
export function nodeStates(roadmap, exercises, progress = {}) {
  return roadmap.nodes.map((node) => {
    const mine = exercisesFor(node, exercises);
    const mark = progress[node.id];
    let state = 'new';
    if (node.tailoring?.priority === 'skip' || mark?.state === 'skip') state = 'skip';
    else if (isSolid(mine)) state = 'solid';
    else if (mine.some((e) => e.passes.length)) state = 'passed';
    else if (mark?.state === 'done' && mark.source !== 'exercise') state = 'claimed';
    else if (mark?.state === 'learning' || mine.some((e) => e.tries)) state = 'learning';
    return { ...node, state };
  });
}

// ---------- skills ----------

// Only read when no file is named: a cjs bundle has no import.meta.url, so the extension names the file.
const defaultStarter = () => new URL('./skill-map.json', import.meta.url);
const KIND_AT = ['milestone', 'topic', 'skill'];

/** The skills as a roadmap, ids `skills.<skill>`: the learner's own list from gh-md-editor, or the starter. */
export function skillMap(starterFile) {
  const own = readObject(path.join(configHome(), 'roadmaps', 'skill-map.json'));
  if (Array.isArray(own?.nodes) && own.nodes.every((n) => isObject(n) && typeof n.id === 'string')) return own;
  const starter = JSON.parse(readFileSync(starterFile ?? defaultStarter(), 'utf8'));
  const flat = (list, parent, depth = 0) => list.flatMap((s, order) => {
    const id = `skills.${s.id}`;
    const node = { id, title: s.title, kind: KIND_AT[Math.min(depth, 2)], blurb: s.blurb, about: s.about, order, parent, aliases: [s.id], prereqs: (s.prereqs ?? []).map((p) => `skills.${p}`) };
    return [node, ...flat(s.children ?? [], id, depth + 1)];
  });
  return { id: 'skills', title: 'Skills', version: 0, nodes: flat(starter.nodes) };
}

/** Each skill with its state and how many of its exercises are passed, in progress and waiting. */
export function skillCounts(exercises, starterFile) {
  const map = skillMap(starterFile);
  const parents = new Set(map.nodes.map((n) => n.parent));
  return nodeStates(map, exercises).map((node) => {
    const count = (state) => exercisesFor(node, exercises).filter((e) => e.state === state).length;
    return { ...node, isGroup: parents.has(node.id), passed: count('passed'), trying: count('trying'), made: count('made') };
  });
}
