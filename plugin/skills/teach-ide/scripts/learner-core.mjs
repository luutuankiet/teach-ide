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

// Readers that take `problems` add {code, file, message} to it for whatever is there but cannot be
// used. A missing file is no problem. A message never quotes a file, as files hold private titles.
const isMissing = (e) => e.code === 'ENOENT' || e.code === 'ENOTDIR';
const unreadable = (file, e) => ({ code: 'unreadable', file, message: `${file} cannot be read (${e.code ?? 'unknown error'})` });

function textOf(file, problems) {
  try { return readFileSync(file, 'utf8'); } catch (e) {
    if (!isMissing(e)) problems.push(unreadable(file, e));
    return null;
  }
}
/** The folders in `dir`. */
function foldersIn(dir, problems) {
  try { return readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(dir, e.name)); } catch (e) {
    if (!isMissing(e)) problems.push(unreadable(dir, e));
    return [];
  }
}
/** The object in a JSON file, or null when it is missing, broken or refused by `problemOf`. */
export function readObject(file, problems = [], problemOf = () => null) {
  const text = textOf(file, problems);
  if (text === null) return null;
  let value;
  try { value = JSON.parse(text); } catch {
    problems.push({ code: 'not-json', file, message: `${file} is not valid JSON` });
    return null;
  }
  const wrong = isObject(value) ? problemOf(value) : 'is not a JSON object';
  if (wrong) problems.push({ code: 'bad-content', file, message: `${file}: ${wrong}` });
  return wrong ? null : value;
}

// ---------- where the exercises are ----------

/** Every teaching-exercises folder below `start`. */
function setsBelow(start, depth) {
  if (path.basename(start) === SET) return [start];
  if (depth === 0) return [];
  return entries(start).filter((e) => e.isDirectory() && !SKIP.has(e.name)).flatMap((e) => setsBelow(path.join(start, e.name), depth - 1));
}
const exercisesBelow = (start, depth, problems) => setsBelow(start, depth)
  .flatMap((set) => foldersIn(set, problems)).flatMap((topic) => foldersIn(topic, problems));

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

const movesProblem = (m) => (m.version === 1 && isObject(m.moved) ? null : 'is not a list of moves this version knows');
const recordProblem = (r) => (typeof r.path === 'string' && path.isAbsolute(r.path) ? null : 'names no exercise folder');

/** The remembered folders. A record stays when its folder is gone: a disk may be unplugged. */
function rememberedExercises(problems) {
  const moved = readObject(path.join(configHome(), 'exercise-moves', 'moved.json'), problems, movesProblem)?.moved ?? {};
  const nowAt = (dir) => {
    let at = dir;
    for (let hop = 0; hop < 4 && !isDir(at); hop++) {
      const to = moved[at];
      if (!isObject(to) || to.deleted || typeof to.path !== 'string') break;
      at = to.path;
    }
    return at;
  };
  let names = [];
  try { names = readdirSync(recordDir()); } catch (e) { if (!isMissing(e)) problems.push(unreadable(recordDir(), e)); }
  return names.filter((name) => /^[0-9a-f]{16}\.json$/.test(name))
    .flatMap((name) => readObject(path.join(recordDir(), name), problems, recordProblem)?.path ?? [])
    .map(nowAt).filter((dir) => isDir(dir) || !moved[dir]?.deleted);
}

/**
 * Every exercise of the learner: those of the projects (one folder or a list), the shared folder's
 * and the remembered ones, without the ignored folders. `save: false` writes nothing. `problems`
 * and `missing` are lists to fill: what cannot be read, and remembered folders that are gone.
 */
export function allExercises(projects, { save = true, problems = [], missing = [] } = {}) {
  const { settings } = readSettings();
  const home = homeFolder(settings);
  const ignored = ignoredFolders(settings);
  const isShown = (dir) => !ignored.some((folder) => under(dir, folder));
  const isExercise = (dir) => {
    try { return statSync(path.join(dir, '.grade')).isDirectory(); } catch (e) {
      if (!isMissing(e) && isShown(dir)) problems.push(unreadable(dir, e));
      return false;
    }
  };
  const realOf = (dirs) => dirs.filter(isExercise).map((d) => realpathSync(d)).filter(isShown);
  const inProjects = [projects].flat().flatMap((project) => exercisesBelow(project, PROJECT_DEPTH, problems));
  const found = realOf([...inProjects, ...(home ? exercisesBelow(home, HOME_DEPTH, problems) : [])]);
  if (save) found.forEach(remember); // also catches those made or graded outside this command
  const remembered = rememberedExercises(problems);
  missing.push(...remembered.filter((dir) => !existsSync(dir) && isShown(dir)));
  return [...new Set([...found, ...realOf(remembered)])].map((dir) => readExercise(dir, problems));
}

// ---------- one exercise ----------

/** The rows of an attempts log. A torn line and a row delivered twice are left out. */
function attemptsOf(file, problems) {
  const seen = new Set();
  let torn = 0;
  const rows = (textOf(file, problems) ?? '').split('\n').filter((line) => line.trim()).flatMap((line) => {
    let row = null;
    try { row = JSON.parse(line); } catch { /* counted below */ }
    if (!isObject(row)) { torn++; return []; }
    if (row.eid && seen.has(row.eid)) return [];
    seen.add(row.eid);
    return [row];
  });
  if (torn) problems.push({ code: 'torn-lines', file, message: `${file}: ${torn} ${torn === 1 ? 'line' : 'lines'} cannot be read; the other lines still count` });
  const reopened = rows.findLastIndex((r) => r.event === 'reopened');
  return rows.filter((r, i) => !(r.event === 'manual-complete' && i < reopened));
}

/**
 * One exercise and its state: `made` (never graded), `trying` (graded, no pass), `passed` (by the
 * grader) or `marked` (the learner ticked it off; no proof).
 */
export function readExercise(dir, problems = []) {
  const card = readObject(path.join(dir, '.grade', 'lesson.json'), problems) ?? {};
  const rows = attemptsOf(path.join(dir, '.grade', 'attempts.jsonl'), problems);
  const isDated = (r) => typeof r.ts === 'string' && Number.isFinite(Date.parse(r.ts));
  const graded = rows.filter((r) => r.event === 'graded').sort((a, b) => String(a.ts ?? '').localeCompare(String(b.ts ?? '')));
  const passed = graded.filter((r) => r.verdict === 'pass');
  const marked = rows.some((r) => r.event === 'manual-complete');
  return {
    dir, card, tries: graded.length,
    state: passed.length ? 'passed' : marked ? 'marked' : graded.length ? 'trying' : 'made',
    passes: passed.filter(isDated).map((r) => r.ts),
    graded: graded.filter(isDated).map((r) => ({ ts: r.ts, pass: r.verdict === 'pass' })),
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
  return starterSkillMap(starterFile);
}

/** The skill map that comes with teach-ide. */
export function starterSkillMap(starterFile) {
  const starter = JSON.parse(readFileSync(starterFile ?? defaultStarter(), 'utf8'));
  const flat = (list, parent, depth = 0) => list.flatMap((s, order) => {
    const id = `skills.${s.id}`;
    const node = { id, title: s.title, kind: KIND_AT[Math.min(depth, 2)], blurb: s.blurb, about: s.about, order, parent, aliases: [s.id], prereqs: (s.prereqs ?? []).map((p) => `skills.${p}`) };
    return [node, ...flat(s.children ?? [], id, depth + 1)];
  });
  return { id: 'skills', title: 'Skills', version: 0, nodes: flat(starter.nodes) };
}

/** Each skill with its state and how many of its exercises are passed, in progress and waiting. */
export const skillCounts = (exercises, starterFile) => countsOf(skillMap(starterFile), exercises);

/** The same for a skill map that is already read. */
export function countsOf(map, exercises, progress = {}) {
  const parents = new Set(map.nodes.map((n) => n.parent));
  return nodeStates(map, exercises, progress).map((node) => {
    const mine = exercisesFor(node, exercises);
    const count = (state) => mine.filter((e) => e.state === state).length;
    return { ...node, isGroup: parents.has(node.id), passed: count('passed'), trying: count('trying'), made: count('made') };
  });
}
