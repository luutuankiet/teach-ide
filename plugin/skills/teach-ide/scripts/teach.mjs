// teach: what the learner has proven, where exercises go, and the roadmap files.
// The roadmap files and exercise folders are shared with gh-md-editor, so fields
// this script does not know are kept, and every rewrite is a temp file + rename.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  LEVELS, SET, allExercises, configHome, entries, exercisesFor, isDir, isObject, nodeStates, pace, readText, remember, skillCounts, skillMap,
} from './learner-core.mjs';
import { activeFocus, titleOf } from './home-data.mjs';
import { readRoot } from '../../../hooks/exercise-root.mjs';
import { folderForNew, homeFolder, madeFor, realish, today, under, writeRoot } from './exercise-place.mjs';

const USAGE = `teach brief [--topic WORDS] [--roadmap ID] [--limit N] [--project DIR]
teach brief --skills [--topic WORDS]
teach brief --node ID
teach search WORDS [--project DIR]
teach where --project DIR [--new TOPIC/NN-SLUG]
teach new --project DIR --new TOPIC/NN-SLUG
teach check EXERCISE
teach finish EXERCISE
teach verdict pass|retry --exercise DIR --message TEXT
teach roadmap list | show ID | create --file F | edit ID --version N --file OPS`;
const KINDS = ['milestone', 'topic', 'skill'];
const ROADMAP_ID = /^[a-z0-9-]{1,40}$/;
const NODE_ID = /^[a-z0-9-]+(\.[a-z0-9-]+)*$/;
const CARD_NODE = /^[a-z0-9-]{1,40}(\.[a-z0-9-]{1,40}){1,7}$/;
const EXIT = { usage: 2, nothing: 3, stale: 4 };

class Stop extends Error { constructor(code, message) { super(message); this.code = code; } }
const stop = (message, code = EXIT.usage) => { throw new Stop(code, message); };
const say = (line = '') => console.log(line);

function readJson(file, fallback) {
  const text = readText(file);
  if (text === null) return fallback;
  try { return JSON.parse(text); } catch (e) { return stop(`${file} is not valid JSON: ${e.message}`, 1); }
}

function writeJson(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  const temp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`);
  try {
    writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`);
    renameSync(temp, file);
  } finally { rmSync(temp, { force: true }); }
}

// ---------- exercises ----------

/** The exercise folder at or above `start`, or null. */
function exerciseAt(start) {
  for (let at = start; at !== path.dirname(at); at = path.dirname(at)) if (isDir(path.join(at, '.grade'))) return at;
  return null;
}

/** The project a folder belongs to; for an exercise, the one it was made for. */
function projectOf(start) {
  if (!isDir(start)) stop(`${start} is not a folder`);
  const real = realpathSync(start);
  const exercise = exerciseAt(real);
  if (!exercise) return real;
  return madeFor(exercise) ?? homeFolder();
}

// ---------- roadmaps ----------

const roadmapDir = () => path.join(configHome(), 'roadmaps');
const roadmapFile = (id) => path.join(roadmapDir(), `roadmap-${ROADMAP_ID.test(id ?? '') ? id : stop(`bad roadmap id ${id}`)}.json`);
const loadRoadmap = (id) => readJson(roadmapFile(id), null) ?? stop(`no roadmap ${id}`);
const allRoadmaps = () => entries(roadmapDir()).flatMap(({ name }) => {
  const id = /^roadmap-([a-z0-9-]{1,40})\.json$/.exec(name)?.[1];
  return id ? [loadRoadmap(id)] : [];
});

function roadmapProblems(roadmap) {
  if (!isObject(roadmap)) return ['the roadmap is not an object'];
  const out = [];
  if (!ROADMAP_ID.test(String(roadmap.id))) out.push('id must be 1 to 40 lowercase letters, digits or dashes');
  if (typeof roadmap.title !== 'string' || !roadmap.title.trim()) out.push('title is empty');
  if (!Array.isArray(roadmap.nodes) || !roadmap.nodes.every(isObject)) return [...out, 'nodes must be a list of objects'];
  const byId = new Map(roadmap.nodes.map((n) => [n.id, n]));
  if (byId.size !== roadmap.nodes.length) out.push('a node id appears twice');
  for (const n of roadmap.nodes) {
    if (!NODE_ID.test(String(n.id)) || !String(n.id).startsWith(`${roadmap.id}.`)) out.push(`${n.id}: the id must start with ${roadmap.id}. and use a-z, 0-9, dashes and dots`);
    if (typeof n.title !== 'string' || !n.title.trim()) out.push(`${n.id}: no title`);
    if (!KINDS.includes(n.kind)) out.push(`${n.id}: kind must be milestone, topic or skill`);
    if (!Number.isFinite(n.order)) out.push(`${n.id}: order must be a number`);
    if (n.blurb !== undefined && (typeof n.blurb !== 'string' || n.blurb.length > 280)) out.push(`${n.id}: blurb must be text of at most 280 characters`);
    if (n.parent !== undefined && !byId.has(n.parent)) out.push(`${n.id}: parent ${n.parent} is not in the roadmap`);
    for (const key of ['prereqs', 'aliases']) {
      if (n[key] !== undefined && (!Array.isArray(n[key]) || n[key].length > 20 || !n[key].every((v) => NODE_ID.test(String(v))))) out.push(`${n.id}: ${key} must be a list of at most 20 ids`);
    }
    for (const p of Array.isArray(n.prereqs) ? n.prereqs : []) if (!byId.has(p)) out.push(`${n.id}: prereq ${p} is not in the roadmap`);
  }
  if (out.length) return out;
  const loops = (nextOf) => {
    const state = new Map();
    const visit = (id) => {
      if (state.has(id)) return state.get(id) === 'open';
      state.set(id, 'open');
      const found = nextOf(byId.get(id)).some(visit);
      state.set(id, 'closed');
      return found;
    };
    return [...byId.keys()].some(visit);
  };
  if (loops((n) => n.prereqs ?? [])) out.push('the prerequisites go round in a circle');
  if (loops((n) => (n.parent ? [n.parent] : []))) out.push('the parents go round in a circle');
  return out;
}

function saveRoadmap(roadmap, expected) {
  const problems = roadmapProblems(roadmap);
  if (problems.length) stop(`nothing was stored:\n- ${problems.join('\n- ')}`);
  if (Buffer.byteLength(JSON.stringify(roadmap)) > 512 * 1024) stop('nothing was stored: the roadmap is over 512 KB');
  const file = roadmapFile(roadmap.id);
  const have = readJson(file, null)?.version ?? 0;
  if (have !== expected) stop(`nothing was stored: you sent version ${expected}, the file has ${have}. Run \`teach roadmap show ${roadmap.id}\` again.`, EXIT.stale);
  writeJson(file, { ...roadmap, version: have + 1, updatedAt: new Date().toISOString() });
  say(`stored ${roadmap.id}, version ${have + 1}, ${roadmap.nodes.length} nodes`);
}

const SETTABLE = ['title', 'kind', 'blurb', 'prereqs', 'aliases', 'order', 'parent'];
function applyOp(nodes, op) {
  if (!isObject(op)) stop('each change must be an object');
  const id = op.op === 'add' ? op.node?.id : op.id;
  const at = nodes.findIndex((n) => n.id === id);
  if (op.op === 'add') {
    if (!isObject(op.node) || at !== -1) stop(`add ${id}: ${at === -1 ? 'no node given' : 'it exists already'}`);
    nodes.push(op.node);
    return;
  }
  if (!['set', 'move', 'remove'].includes(op.op)) stop(`unknown change ${op.op}; use add, set, move or remove`);
  if (at === -1) stop(`${op.op} ${id}: no such node`);
  if (op.op === 'remove') { nodes.splice(at, 1); return; }
  const allowed = op.op === 'move' ? ['parent', 'order'] : [...SETTABLE, 'prereqs+', 'prereqs-', 'aliases+', 'aliases-'];
  for (const [key, value] of Object.entries(op)) {
    if (key === 'op' || key === 'id') continue;
    if (!allowed.includes(key)) stop(`${op.op} ${id}: ${key} cannot be changed here`);
    const field = key.replace(/[+-]$/, '');
    const items = [value].flat();
    if (key.endsWith('+')) nodes[at][field] = [...new Set([...(nodes[at][field] ?? []), ...items])];
    else if (key.endsWith('-')) nodes[at][field] = (nodes[at][field] ?? []).filter((v) => !items.includes(v));
    else if (field === 'parent' && value === null) delete nodes[at].parent;
    else nodes[at][field] = value;
  }
}

const statesOf = (r, exercises) => nodeStates(r, exercises, readJson(path.join(roadmapDir(), `progress-${r.id}.json`), {}));

// ---------- commands ----------

const wordsOf = (text) => String(text ?? '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
/** How many of the words appear in the text; no words matches everything. */
const hits = (words, text) => words.filter((w) => text.toLowerCase().includes(w)).length;
const exerciseText = (e) => [e.name, e.card.principle, e.card.pattern, ...[e.card.tags ?? []].flat(), ...[e.card.nodes ?? []].flat()].join(' ');
const nodeText = (n) => [n.id, n.title, n.blurb, ...(n.aliases ?? [])].join(' ');
function best(list, words, textOf) {
  if (!words.length) return list;
  return list.map((item) => [hits(words, textOf(item)), item]).filter(([n]) => n).sort((a, b) => b[0] - a[0]).map(([, item]) => item);
}
const tries = (n) => (n === 1 ? '1 try' : `${n} tries`);
function resultOf(e) {
  if (e.state === 'passed') return `passed ${e.passes[0]?.slice(0, 10) ?? 'on an unknown day'}`;
  if (e.state === 'marked') return 'marked done by hand, no pass';
  return e.state === 'made' ? 'not started' : `${tries(e.tries)}, no pass, last ${e.last.slice(0, 10) || 'unknown'}`;
}

// The editor sets this to its own address for files; exercises have the one next to it.
const LINK_BASE = /^[a-z][a-z0-9+.-]*:\/\/[\w.-]+\/open$/i.test(process.env.TEACH_IDE_LINK_BASE ?? '') ? process.env.TEACH_IDE_LINK_BASE.replace(/open$/, 'exercise') : null;
const encode = (text) => encodeURIComponent(text).replace(/[()'*!]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
/** The title on the exercise's card, as a link that opens it when an editor can. */
function titleLink(dir) {
  const title = titleOf(path.basename(dir));
  return LINK_BASE ? `[${title.replace(/[\\[\]*]/g, '\\$&')}](${LINK_BASE}?path=${encode(dir)})` : title;
}
const shortLine = (e) => `${titleLink(e.dir)} ${e.name} (${e.level}, ${resultOf(e)}): ${e.card.pattern ?? 'no card'}`;
const exerciseLine = (e) => `${shortLine(e)}  ${e.dir}`;
const nodeLine = (n) => `${n.id} [${n.state}]: ${n.title}`;
const inState = (exercises, state) => exercises.filter((e) => e.state === state).sort((a, b) => b.last.localeCompare(a.last));
function section(title, lines, limit) {
  if (!lines.length) return;
  say(title);
  for (const line of lines.slice(0, limit)) say(`  ${line}`);
  if (lines.length > limit) say(`  (${lines.length - limit} more)`);
}

function skills(exercises, words, limit) {
  const all = skillCounts(exercises).filter((s) => !s.isGroup);
  const rows = best(all, words, nodeText).map((s) => {
    const counts = [[s.passed, 'passed'], [s.trying, 'in progress'], [s.made, 'not started']].filter(([n]) => n).map(([n, what]) => `${n} ${what}`);
    return `${s.aliases?.[0] ?? s.id}${counts.length ? ` [${s.state}] ${counts.join(', ')}` : ''}: ${s.title}`;
  });
  section(`SKILLS, ${all.filter((s) => s.passed).length} of ${all.length} with a pass`, rows, limit);
  return rows.length ? 0 : EXIT.nothing;
}

/** What the exercises prove about one topic of a roadmap, or one skill. */
function topicEvidence(id, exercises, limit) {
  const maps = [...allRoadmaps().map((r) => statesOf(r, exercises)), nodeStates(skillMap(), exercises)];
  const nodes = maps.find((list) => list.some((n) => n.id === id || n.id === `skills.${id}`)) ?? stop(`no topic or skill ${id}`);
  const node = nodes.find((n) => n.id === id || n.id === `skills.${id}`);
  const mine = exercisesFor(node, exercises);
  say(nodeLine(node));
  say(`${mine.length} exercises, ${tries(mine.reduce((sum, e) => sum + e.tries, 0))}, ${mine.filter((e) => e.passes.length).length} passed`);
  section('EXERCISES', [...mine].sort((a, b) => b.last.localeCompare(a.last)).map((e) => {
    const passes = e.passes.map((ts) => ts.slice(0, 10)).join(', ');
    return passes ? `${titleLink(e.dir)} ${e.name} (${e.level}, ${tries(e.tries)}, passed ${passes}): ${e.card.pattern ?? 'no card'}  ${e.dir}` : exerciseLine(e);
  }), limit);
  section('PREREQUISITES', nodes.filter((n) => (node.prereqs ?? []).includes(n.id)).map(nodeLine), limit);
  return 0;
}

/** The active focus session: its exercises left to do, in its own order, and how near a topic is to it. */
function focusOf(exercises) {
  const session = activeFocus();
  if (!session) return null;
  const idOf = (e) => `ex:${e.name.split(path.sep).join('/')}`;
  // Two projects can have the same exercise: the first one counts, as on the Focus page.
  const items = session.items.flatMap((id) => exercises.find((e) => idOf(e) === id) ?? []);
  // One marked done by hand is not passed, and not left to do either.
  const count = (state) => items.filter((e) => e.state === state).length;
  const left = items.filter((e) => e.state !== 'passed' && e.state !== 'marked');
  const concepts = new Set((Array.isArray(session.concepts) ? session.concepts : []).map((c) => c?.node));
  const placeOf = (n) => {
    const at = left.findIndex((e) => exercisesFor(n, [e]).length);
    if (at >= 0) return at;
    return concepts.has(n.id) || exercisesFor(n, items).length ? left.length : Infinity;
  };
  return { title: session.title, passed: count('passed'), marked: count('marked'), total: session.items.length, left, placeOf };
}

function brief(opt) {
  const limit = opt.limit === undefined ? 8 : Number(opt.limit);
  if (!Number.isInteger(limit) || limit < 1) stop('--limit must be a whole number above 0');
  const words = wordsOf(opt.topic);
  const exercises = allExercises(projectOf(path.resolve(opt.project ?? '.')));
  if (opt.node) return topicEvidence(opt.node, exercises, limit);
  if (opt.skills) return skills(exercises, words, opt.limit ? limit : Infinity);
  const roadmaps = opt.roadmap ? [loadRoadmap(opt.roadmap)] : allRoadmaps();
  if (!exercises.length && !roadmaps.length) { say('nothing yet: no exercises and no roadmap. aim: intro. `teach brief --skills` lists skills to start from'); return EXIT.nothing; }
  const nodes = roadmaps.flatMap((r) => statesOf(r, exercises));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const proven = (id) => ['solid', 'passed', 'skip'].includes(byId.get(id)?.state);
  const open = (n) => !proven(n.id) && n.kind !== 'milestone';
  const near = best(nodes, words, nodeText);
  const gaps = [...new Set(near.flatMap((n) => n.prereqs ?? []))].filter((id) => byId.has(id) && !proven(id)).map((id) => byId.get(id));
  const p = pace(exercises);
  say(`${exercises.length} exercises, ${inState(exercises, 'passed').length} passed; roadmaps: ${roadmaps.map((r) => r.id).join(', ') || 'none, see `teach brief --skills`'}`);
  say(p.recent ? `PACE first try ${p.rate}% over the last ${p.recent}` : 'PACE nothing graded yet');
  say(`aim: ${p.aim}`);
  const focus = focusOf(exercises);
  const others = (state) => inState(exercises, state).filter((e) => !focus?.left.includes(e));
  const ready = near.filter((n) => open(n) && (n.prereqs ?? []).every(proven)).map((n) => [focus ? focus.placeOf(n) : 0, n]);
  const suggested = ready.sort(([a], [b]) => (a === b ? 0 : a - b)).map(([at, n]) => `${nodeLine(n)}${at === Infinity ? ' (outside the focus session)' : ''}`);
  if (focus) section(`FOCUS SESSION "${focus.title}", ${focus.passed} of ${focus.total} passed${focus.marked ? `, ${focus.marked} marked done by hand` : ''} (offer these first, in this order)`, focus.left.map(exerciseLine), limit);
  section('IN PROGRESS (offer to resume)', others('trying').map(exerciseLine), limit);
  section('NOT STARTED (do not build again)', others('made').map(exerciseLine), limit);
  section('SUGGEST', suggested, limit);
  section('GAPS (a prerequisite with no pass)', gaps.map(nodeLine), limit);
  section('SOLID', nodes.filter((n) => n.state === 'solid').map(nodeLine), limit);
  section('PRACTICING', nodes.filter((n) => n.state === 'passed').map(nodeLine), limit);
  section('PASSED', inState(exercises, 'passed').map(shortLine), limit);
  if (words.length) section('NEAR', best(exercises, words, exerciseText).map(exerciseLine), limit);
  section('IDS', near.map(nodeLine), limit * 3);
  return 0;
}

function search(opt, args) {
  const words = wordsOf(args.join(' '));
  if (!words.length) stop('search needs a word');
  const exercises = allExercises(projectOf(path.resolve(opt.project ?? '.')));
  const foundExercises = best(exercises, words, exerciseText);
  const foundNodes = best(allRoadmaps().flatMap((r) => statesOf(r, exercises)), words, nodeText);
  section('EXERCISES', foundExercises.map(exerciseLine), 12);
  section('ROADMAP', foundNodes.map((n) => `${n.id} [${n.state}]: ${n.title}`), 12);
  if (foundExercises.length || foundNodes.length) return 0;
  say('nothing found');
  return EXIT.nothing;
}

/** Prints where a new exercise goes. `dir` is null when no name was asked for or the name is taken. */
async function place(opt) {
  const project = projectOf(path.resolve(opt.project ?? '.'));
  const { folder, warning } = await folderForNew(project);
  say(`project: ${project}`);
  say(`folder: ${folder}`);
  if (warning) say(`note: ${warning}. Tell the human.`);
  if (opt.new === undefined) return { project, dir: null };
  if (!/^[a-z0-9][a-z0-9-]*\/\d\d-[a-z0-9-]+$/.test(opt.new)) stop('--new must look like topic/01-short-name');
  const taken = allExercises(project).find((e) => e.name === opt.new);
  const dir = path.join(folder, opt.new);
  say(taken ? `taken: ${taken.dir}` : `free: ${dir}`);
  return { project, dir: taken ? null : dir };
}

async function where(opt) {
  await place(opt);
  return 0;
}

const filesBelow = (dir) => (isDir(dir) ? entries(dir).flatMap((e) => (e.isDirectory() ? filesBelow(path.join(dir, e.name)) : [path.join(dir, e.name)])) : [dir]);
const codeLines = (text) => (text ?? '').split('\n').map((l) => l.trim().replace(/\s+/g, ' ')).filter((l) => l.length > 11 && !/^(#|\/\/|--|"""|import |from )/.test(l));

// Splits a file into its top comment, as plain text without marks or the code gutter, and the rest.
const HEADER_LINE = /^(#!|#.*coding[:=]|# (syntax|escape)=|\/\/ @ts-|\/\/go:build|---\s*$|%YAML|\s*$)/;
function splitComment(text) {
  const lines = (text ?? '').split('\n');
  let start = 0;
  for (let inScript = false; start < lines.length; start++) {
    if (inScript) inScript = lines[start].trimEnd() !== '# ///';
    else if (lines[start].startsWith('# /// script')) inScript = true;
    else if (!HEADER_LINE.test(lines[start])) break;
  }
  const first = lines[start] ?? '';
  const heredoc = /^: <<-?(['"]?)(\w+)\1\s*$/.exec(first)?.[2];
  const block = [['"""', '"""'], ['r"""', '"""'], ['/*', '*/'], ['{#', '#}']].find(([open]) => first.startsWith(open));
  let end = start;
  if (heredoc) end = lines.indexOf(heredoc, start + 1) + 1;
  else if (block) end = lines.findIndex((l, i) => (i === start ? l.slice(block[0].length) : l).includes(block[1]) && i >= start) + 1;
  else while (lines[end]?.startsWith('#')) end++;
  if (end <= start) return { comment: '', rest: text ?? '' };
  const plain = lines.slice(start, end).map((l) => (heredoc || block ? l : l.replace(/^# ?/, '')).replace(/^\s*│ ?/, ''));
  return { comment: plain.join('\n'), rest: [...lines.slice(0, start), ...lines.slice(end)].join('\n') };
}

/** The file the card's `entry` names, or null when it is missing, no file, or outside the exercise. */
function cardEntry(dir) {
  let entry;
  try { entry = JSON.parse(readText(path.join(dir, '.grade', 'lesson.json')))?.entry; } catch { return null; }
  if (typeof entry !== 'string' || !entry || path.isAbsolute(entry)) return null;
  const file = path.join(dir, entry);
  return existsSync(file) && statSync(file).isFile() && under(realish(file), realish(dir)) ? entry : null;
}
const entrypointLine = (file) => /^\W*Entrypoint\W*:\W*([^\s`*]+)/m.exec(readText(file) ?? '')?.[1];

function cardProblems(file) {
  let card;
  try { card = JSON.parse(readText(file)); } catch (e) { return [`.grade/lesson.json is not valid JSON: ${e.message}`]; }
  if (!isObject(card)) return ['.grade/lesson.json is not an object'];
  const out = [];
  if (card.entry !== undefined && !cardEntry(path.resolve(file, '../..'))) out.push(`lesson.json: entry is ${JSON.stringify(card.entry)}, not a file inside this folder`);
  const limits = { principle: 280, pattern: 280 };
  for (const [key, max] of Object.entries(limits)) if (typeof card[key] !== 'string' || !card[key].trim() || card[key].length > max) out.push(`lesson.json: ${key} must be 1 to ${max} characters`);
  if (card.origin?.story?.length > 500) out.push('lesson.json: origin.story is over 500 characters');
  if (!LEVELS.includes(card.difficulty)) out.push('lesson.json: difficulty must be intro, core or stretch');
  if (!Number.isInteger(card.minutes) || card.minutes < 1 || card.minutes > 240) out.push('lesson.json: minutes must be a whole number from 1 to 240');
  const listOk = (key, max, ok) => card[key] === undefined || (Array.isArray(card[key]) && card[key].length <= max && card[key].every((v) => typeof v === 'string' && ok(v)));
  if (!listOk('prerequisites', 6, (v) => v.length <= 120)) out.push('lesson.json: prerequisites must be at most 6 short texts');
  if (!listOk('tags', 8, (v) => /^[a-z0-9-]{1,32}$/.test(v))) out.push('lesson.json: tags must be at most 8 lowercase words');
  const skillIds = new Set([skillMap(), ...allRoadmaps()].flatMap((r) => r.nodes.flatMap((n) => n.aliases ?? [])));
  if (!listOk('skills', 4, (v) => skillIds.has(v))) out.push('lesson.json: skills must be at most 4 ids from `teach brief --skills`');
  const known = new Set(allRoadmaps().flatMap((r) => r.nodes.map((n) => n.id)));
  for (const key of ['nodes', 'buildsOn', 'introduces']) {
    if (!listOk(key, 8, (v) => CARD_NODE.test(v))) out.push(`lesson.json: ${key} must be at most 8 roadmap node ids`);
    else for (const id of card[key] ?? []) if (!known.has(id)) out.push(`lesson.json: ${key} names ${id}, which is on no roadmap`);
  }
  return out;
}

function check(args) {
  const dir = path.resolve(args[0] ?? stop('check needs an exercise folder'));
  if (!isDir(dir)) stop(`${dir} is not a folder`);
  const out = [];
  const at = (...parts) => path.join(dir, ...parts);
  if (path.basename(path.resolve(dir, '../..')) !== SET) out.push(`the folder must be ${SET}/<topic>/<NN-slug>`);
  if (!/^\d\d-[a-z0-9-]+$/.test(path.basename(dir))) out.push('the folder name must look like 01-short-name');
  for (const file of ['.grade/task.md', '.grade/prompt.md', '.grade/lesson.json']) if (!readText(at(file))?.trim()) out.push(`${file} is missing or empty`);
  if (existsSync(at('.grade/lesson.json'))) out.push(...cardProblems(at('.grade/lesson.json')));
  if (existsSync(at('.grade/attempts.jsonl'))) out.push('.grade/attempts.jsonl exists before the first try');
  const home = homeFolder();
  if (home && under(realish(dir), home) && !readRoot(dir)) out.push('.grade/root.json is missing or not valid: `teach new` writes it, for the project the exercise is for');

  const readme = readText(at('README.md')) ?? '';
  // Exercises made before the card had `entry` name the file on an "Entrypoint:" line.
  const entry = cardEntry(dir) ?? entrypointLine(at('README.md')) ?? entrypointLine(at('.grade/task.md'));
  if (!entry) out.push('lesson.json: entry must name the file to edit');
  else if (!existsSync(at(entry))) out.push(`the Entrypoint file ${entry} does not exist`);
  const task = readme.trim() ? '' : splitComment(entry && readText(at(entry))).comment;
  if (entry && existsSync(at(entry)) && !readme.trim() && !task.trim()) out.push(`${entry} has no top comment to explain the exercise`);

  const solutions = entries(at('.grade')).filter((e) => /^solution(\.|$)/.test(e.name)).flatMap((e) => filesBelow(at('.grade', e.name)));
  if (!solutions.length) out.push('.grade/solution.* is missing');
  const starters = filesBelow(at('.grade/starter')).filter((f) => existsSync(f));
  if (!starters.length) out.push('.grade/starter/ is missing or empty');
  for (const file of starters) {
    const name = path.relative(at('.grade/starter'), file);
    if (readText(file) !== readText(at(name))) out.push(`.grade/starter/${name} differs from ${name}`);
  }
  // The comment is the text under test, so it must not count as given code, nor as solution code.
  const codeOf = (file) => codeLines(readme.trim() ? readText(file) : splitComment(readText(file)).rest);
  const given = new Set(starters.filter((f) => !f.endsWith('.md')).flatMap(codeOf));
  const shown = (readme.trim() ? readme : task).replace(/\s+/g, ' ');
  const where = readme.trim() ? 'README.md' : `the top comment of ${entry}`;
  for (const line of new Set(solutions.flatMap(codeOf))) if (!given.has(line) && shown.includes(line)) out.push(`${where} shows a line of the solution: ${line}`);

  if (!out.length) { say('ok'); return 0; }
  for (const problem of out) say(`- ${problem}`);
  return 1;
}

async function create(opt) {
  if (!opt.new) stop('new needs --new topic/01-short-name');
  const { project, dir } = await place(opt);
  if (!dir) return 1;
  if (existsSync(dir)) stop(`${dir} exists already`);
  mkdirSync(path.join(dir, '.grade'), { recursive: true });
  cpSync(path.join(import.meta.dirname, '..', 'grader-prompt.md'), path.join(dir, '.grade', 'prompt.md'));
  const { remote = '' } = await writeRoot(dir, project);
  remember(dir);
  say(`made: ${dir}`);
  say(`createdAt: ${today().replace(/^(....)(..)/, '$1-$2-')}`);
  const repo = /[/:]([^/:]+\/[^/]+?)(?:\.git)?\/?$/.exec(remote)?.[1];
  say(repo ? `repo: ${repo}` : 'repo: none, leave it out of the card');
  return 0;
}

const LEFT_OUT = new Set(['.grade', 'out.txt', '__pycache__', '.venv', 'node_modules']);
// Entry by entry: cpSync refuses to copy a folder into itself, and the starter sits inside the exercise.
function copyVisible(from, to) {
  mkdirSync(to, { recursive: true });
  const filter = (file) => !LEFT_OUT.has(path.basename(file));
  for (const name of readdirSync(from)) cpSync(path.join(from, name), path.join(to, name), { recursive: true, filter });
}

// Runs .grade/check.py in a throwaway copy, with the solution in place when asked.
function runCheck(dir, solved) {
  const home = mkdtempSync(path.join(tmpdir(), 'teach-finish-'));
  try {
    const copy = path.join(home, path.basename(dir));
    copyVisible(dir, copy);
    cpSync(path.join(dir, '.grade'), path.join(copy, '.grade'), { recursive: true });
    if (solved) {
      const entry = cardEntry(dir) ?? entrypointLine(path.join(dir, 'README.md')) ?? 'ex.py';
      const tree = path.join(copy, '.grade', 'solution');
      if (isDir(tree)) cpSync(tree, copy, { recursive: true });
      else cpSync(path.join(copy, '.grade', `solution${path.extname(entry)}`), path.join(copy, entry));
    }
    const args = ['.grade/check.py'];
    let run = spawnSync('uv', ['run', '--quiet', ...args], { cwd: copy, encoding: 'utf8', timeout: 180000 });
    if (run.error?.code === 'ENOENT') run = spawnSync('python3', args, { cwd: copy, encoding: 'utf8', timeout: 180000 });
    if (run.error) stop(`check.py did not run: ${run.error.message}`);
    return { ok: run.status === 0, out: `${run.stdout}${run.stderr}`.trim().split('\n').slice(-15).join('\n') };
  } finally { rmSync(home, { recursive: true, force: true }); }
}

function finish(args) {
  const dir = path.resolve(args[0] ?? stop('finish needs an exercise folder'));
  if (!isDir(path.join(dir, '.grade'))) stop(`${dir} is not an exercise folder`);
  if (existsSync(path.join(dir, '.grade', 'attempts.jsonl'))) stop('the learner has already tried this one; its starting files stay as they are');
  remember(dir);
  const starter = path.join(dir, '.grade', 'starter');
  rmSync(starter, { recursive: true, force: true });
  copyVisible(dir, starter);
  let bad = false;
  if (existsSync(path.join(dir, '.grade', 'check.py')) && entries(path.join(dir, '.grade')).some((e) => /^solution(\.|$)/.test(e.name))) {
    const before = runCheck(dir, false);
    if (before.ok) { bad = true; say('- the starting files already pass check.py, so there is nothing to learn'); }
    else say(`the starting files fail; is this the reason the Goal names?\n${before.out}`);
    const after = runCheck(dir, true);
    if (!after.ok) { bad = true; say(`- your solution does not pass check.py:\n${after.out}`); }
  } else say('no check.py: run the starting files (must fail) and your solution (must pass) yourself');
  const code = check([dir]);
  if (!bad && code === 0) say(`exercise: ${titleLink(dir)}`);
  return bad ? 1 : code;
}

function verdict(opt, args) {
  if (!['pass', 'retry'].includes(args[0])) stop('verdict needs pass or retry');
  const dir = path.resolve(opt.exercise ?? stop('verdict needs --exercise'));
  if (!isDir(path.join(dir, '.grade'))) stop(`${dir} is not an exercise`);
  if (!opt.message?.trim()) stop('verdict needs --message');
  // The check itself ends with a JSON line. A chat opened about it later has TEACH_IDE_CHAT too, and may save.
  if (process.env.TEACH_IDE_GRADER && !process.env.TEACH_IDE_CHAT) stop('this session was started to grade: end with the JSON line instead');
  const file = path.join(dir, '.grade', 'attempts.jsonl');
  const torn = readText(file)?.match(/[^\n]$/) ? '\n' : '';
  const row = { ts: new Date().toISOString(), eid: randomUUID(), event: 'graded', verdict: args[0], message: opt.message, session_id: null };
  appendFileSync(file, `${torn}${JSON.stringify(row)}\n`);
  remember(dir);
  say(`recorded ${args[0]}`);
  return 0;
}

function roadmap(opt, [action, id]) {
  const fromFile = () => readJson(path.resolve(opt.file ?? stop('--file is missing')), null) ?? stop(`no file ${opt.file}`);
  if (action === 'list') {
    const all = allRoadmaps();
    for (const r of all) say(`${r.id} (version ${r.version}, ${r.nodes.length} nodes): ${r.title}`);
    if (!all.length) say('no roadmap yet');
    return all.length ? 0 : EXIT.nothing;
  }
  if (action === 'show') { say(JSON.stringify(loadRoadmap(id), null, 2)); return 0; }
  if (action === 'create') { saveRoadmap(fromFile(), 0); return 0; }
  if (action !== 'edit') return stop('use: roadmap list, show, create or edit');
  if (!/^\d+$/.test(opt.version ?? '')) stop('edit needs --version N, the version `show` printed');
  const ops = fromFile();
  if (!Array.isArray(ops) || ops.length < 1 || ops.length > 100) stop('the file must hold a list of 1 to 100 changes');
  const next = loadRoadmap(id);
  for (const op of ops) applyOp(next.nodes, op);
  saveRoadmap(next, Number(opt.version));
  return 0;
}

const OPTIONS = {
  brief: ['topic', 'roadmap', 'limit', 'project', 'node', 'skills'], search: ['project'], where: ['project', 'new'],
  new: ['project', 'new'], check: [], finish: [], verdict: ['exercise', 'message'], roadmap: ['file', 'version'],
};
function main([command, ...rest]) {
  if (['help', '--help', undefined].includes(command)) { say(USAGE); return command ? 0 : EXIT.usage; }
  if (!Object.hasOwn(OPTIONS, command)) stop(`unknown command ${command}\n${USAGE}`);
  const opt = {};
  const args = [];
  for (let i = 0; i < rest.length; i++) {
    if (!rest[i].startsWith('--')) { args.push(rest[i]); continue; }
    const key = rest[i].slice(2);
    if (!OPTIONS[command].includes(key)) stop(`${command} has no option --${key}\n${USAGE}`);
    if (key === 'skills') { opt.skills = true; continue; }
    if (rest[++i] === undefined) stop(`--${key} needs a value`);
    opt[key] = rest[i];
  }
  return { brief, search, where, new: create, check: (_, a) => check(a), finish: (_, a) => finish(a), verdict, roadmap }[command](opt, args);
}

try { process.exitCode = await main(process.argv.slice(2)); } catch (e) {
  console.error(`teach: ${e.message}`);
  process.exitCode = e instanceof Stop ? e.code : 1;
}
