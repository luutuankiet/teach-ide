// Everything the exercise home shows, read from the small files both products share. It writes
// nothing and never throws for a bad file: `problems` names each one, and the rest still shows.
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { HOME_KEY, homeFolder, locateHome, madeFor, readSettings, settingsFile } from './exercise-place.mjs';
import { LEVELS, allExercises, configHome, countsOf, isDir, nodeStates, readObject, starterSkillMap } from './learner-core.mjs';
import { focusProblem, guessesProblem, roadmapProblem, sessionProblem, stateProblem } from './map-files.mjs';

// The learning graph knows fewer states than the core. This only renames them.
const GRAPH_EXERCISE = { made: 'new', trying: 'attempted', passed: 'done', marked: 'done' };
const graphNodeState = (state) => (state === 'solid' || state === 'passed' ? 'done' : state);
const CARD_LISTS = ['nodes', 'skills', 'buildsOn', 'principles', 'tags'];

// ---------- exercises ----------

/** `02-latest-answer-wins` reads as `Latest answer wins`. */
export function titleOf(name) {
  const words = name.replace(/^\d+[-_. ]+/, '').replace(/[-_]+/g, ' ').trim() || name;
  return words[0].toUpperCase() + words.slice(1);
}

/** The lesson card without the fields that are not what they should be. */
function cleanCard({ dir, card }, problems) {
  const clean = { ...card };
  const bad = [];
  for (const key of CARD_LISTS) {
    if (card[key] === undefined) continue;
    const list = [card[key]].flat();
    clean[key] = list.filter((v) => typeof v === 'string');
    if (clean[key].length < list.length) bad.push(key);
  }
  if (card.difficulty !== undefined && !LEVELS.includes(card.difficulty)) { delete clean.difficulty; bad.push('difficulty'); }
  if (card.principle !== undefined && typeof card.principle !== 'string') { delete clean.principle; bad.push('principle'); }
  const file = path.join(dir, '.grade', 'lesson.json');
  if (bad.length) problems.push({ code: 'dropped-fields', file, message: `${file}: values that are not valid were left out of ${bad.join(', ')}` });
  return clean;
}

/** The learner's own calendar day, or null for a time that is none. */
function localDay(time) {
  const d = new Date(time);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** {day: [tries, passes]} */
function triesByDay(graded) {
  const days = {};
  for (const { ts, pass } of graded) {
    const cell = (days[localDay(ts)] ??= [0, 0]);
    cell[0]++;
    if (pass) cell[1]++;
  }
  return days;
}

function exerciseRow(exercise, home, problems) {
  const { dir, state, tries, last, level, firstTry } = exercise;
  const [topic, name] = exercise.name.split(path.sep);
  const lesson = cleanCard(exercise, problems);
  readObject(path.join(dir, '.grade', 'root.json'), problems); // madeFor() ignores a broken one
  return {
    dir, path: dir, topicPath: path.dirname(dir), topic, name, title: titleOf(name),
    coreState: state, state: GRAPH_EXERCISE[state], ...(GRAPH_EXERCISE[state] === 'done' ? { byHand: state === 'marked' } : {}),
    level, tags: lesson.tags ?? [], tries, firstTry, last: last || null, byDay: triesByDay(exercise.graded),
    project: madeFor(dir, home), lesson, summary: lesson.principle ?? null,
  };
}

/** Tries and passes per day of all exercises, oldest first. Days without a try are left out. */
function activityOf(rows) {
  const days = new Map();
  for (const [d, [tries, passes]] of rows.flatMap((row) => Object.entries(row.byDay))) {
    const day = days.get(d) ?? { d, tries: 0, passes: 0 };
    days.set(d, { d, tries: day.tries + tries, passes: day.passes + passes });
  }
  return [...days.values()].sort((a, b) => a.d.localeCompare(b.d));
}

function topicMetaOf(rows, problems) {
  const isTopic = (t) => ((t.title === undefined || typeof t.title === 'string')
    && (t.nodes === undefined || (Array.isArray(t.nodes) && t.nodes.every((n) => typeof n === 'string'))) ? null : 'title must be text and nodes a list of text');
  const folders = [...new Set(rows.map((row) => row.topicPath))];
  return Object.fromEntries(folders.map((dir) => [dir, readObject(path.join(dir, 'topic.json'), problems, isTopic)]).filter(([, meta]) => meta));
}

// ---------- roadmaps and skills ----------

const roadmapDir = () => path.join(configHome(), 'roadmaps');
const progressOf = (id, problems) => readObject(path.join(roadmapDir(), `progress-${id}.json`), problems) ?? {};

/** {roadmaps, roadmapStatus}: why the list is empty is a different answer than an empty list. */
function readRoadmaps(exercises, problems) {
  const dir = roadmapDir();
  let names = [];
  try { names = readdirSync(dir); } catch (e) {
    if (e.code !== 'ENOENT') {
      const message = `The roadmaps folder ${dir} cannot be read (${e.code}).`;
      problems.push({ code: 'unreadable', file: dir, message });
      return { roadmaps: [], roadmapStatus: { status: 'unreadable', message } };
    }
  }
  const ids = names.flatMap((name) => /^roadmap-([a-z0-9-]{1,40})\.json$/.exec(name)?.[1] ?? []).sort();
  if (!ids.length) return { roadmaps: [], roadmapStatus: { status: 'none', message: `There is no roadmap on this computer yet. Roadmaps are read from ${dir}.` } };
  const roadmaps = ids.flatMap((id) => {
    const hasSameId = (r) => roadmapProblem(r) ?? (r.id === id ? null : 'its id is not the one in the file name');
    const roadmap = readObject(path.join(dir, `roadmap-${id}.json`), problems, hasSameId);
    return roadmap ? [{ ...roadmap, nodes: nodeStates(roadmap, exercises, progressOf(id, problems)) }] : [];
  });
  if (roadmaps.length) return { roadmaps, roadmapStatus: { status: 'ok', message: null } };
  return { roadmaps, roadmapStatus: { status: 'all-broken', message: `None of the ${ids.length} roadmap files in ${dir} can be read.` } };
}

/** The learner's own skill map, or the starter. A broken own map is a problem that says so. */
function readSkills(exercises, starterFile, problems) {
  const found = [];
  const own = readObject(path.join(roadmapDir(), 'skill-map.json'), found, roadmapProblem);
  problems.push(...found.map((p) => ({ ...p, message: `${p.message}. The starter skill map is shown instead.` })));
  let skillMap = own;
  try { skillMap ??= starterSkillMap(starterFile); } catch {
    const file = String(starterFile ?? 'skill-map.json');
    problems.push({ code: 'no-starter', file, message: `The starter skill map ${file} cannot be read. Installing teach-ide again brings it back.` });
    return { skillMap: null, skillSource: 'none', skillCounts: {} };
  }
  const counts = countsOf(skillMap, exercises, progressOf('skills', problems));
  return {
    skillMap, skillSource: own ? 'own' : 'starter',
    skillCounts: Object.fromEntries(counts.map(({ id, state, isGroup, passed, trying, made }) => [id, { state, isGroup, passed, trying, made }])),
  };
}

// ---------- the map folder ----------

function readFocus(problems) {
  const file = path.join(configHome(), 'map', 'focus.json');
  const focus = readObject(file, problems, focusProblem);
  if (!focus) return { version: 1, sessions: {}, active: null };
  const good = Object.entries(focus.sessions).filter(([id, session], i) => {
    const wrong = sessionProblem(id, session);
    if (wrong) problems.push({ code: 'bad-session', file, message: `${file}: focus session ${i + 1} was left out, ${wrong}` });
    return !wrong;
  });
  const sessions = Object.fromEntries(good);
  return { ...focus, sessions, active: Object.hasOwn(sessions, focus.active ?? '') ? focus.active : null };
}

/** The focus session the learner is in, or null. */
export function activeFocus() {
  const { sessions, active } = readFocus([]);
  const session = sessions[active];
  return session && !session.endedAt ? session : null;
}

function settingsProblems() {
  const { settings, problem } = readSettings();
  if (problem) return [{ code: 'bad-settings', file: settingsFile(), message: problem }];
  const { error } = locateHome(settings[HOME_KEY], settings);
  return error ? [{ code: 'bad-settings', file: settingsFile(), message: `${settingsFile()}: ${HOME_KEY} is not used, ${error}` }] : [];
}

// ---------- all of it ----------

/**
 * The data of the home page. `projects` are the open folders, possibly none. `starterFile` is the
 * starter skill map; a bundle must name it. The answer can go to gh-md-editor's learning graph as it is.
 */
export function homeData(projects = [], { starterFile } = {}) {
  const problems = settingsProblems();
  const missing = [];
  for (const dir of projects) if (!isDir(dir)) problems.push({ code: 'no-project', file: dir, message: `The open folder ${dir} cannot be found.` });
  const found = allExercises(projects, { save: false, problems, missing });
  const home = homeFolder();
  const exercises = found.map((exercise) => exerciseRow(exercise, home, problems));
  const { roadmaps, roadmapStatus } = readRoadmaps(found, problems);
  const skills = readSkills(found, starterFile, problems);
  const nodes = [...Object.entries(skills.skillCounts).map(([id, { state }]) => ({ id, state })), ...roadmaps.flatMap((r) => r.nodes)];
  const mapState = readObject(path.join(configHome(), 'map', 'state.json'), problems, stateProblem);
  const guesses = readObject(path.join(configHome(), 'map', 'guesses.json'), problems, guessesProblem);
  return {
    exercises, missing, topicMeta: topicMetaOf(exercises, problems), activity: activityOf(exercises),
    roadmaps, roadmapStatus, ...skills, progress: Object.fromEntries(nodes.map((n) => [n.id, graphNodeState(n.state)])),
    focus: readFocus(problems), mapState, overrides: mapState?.overrides ?? null, guesses, principles: guesses?.principles ?? [],
    problems,
  };
}
