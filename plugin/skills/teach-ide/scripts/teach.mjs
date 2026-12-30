// teach: what the learner has proven, where exercises go, and the roadmap files.
// The roadmap files and exercise folders are shared with gh-md-editor, so fields
// this script does not know are kept, and every rewrite is a temp file + rename.
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';

const USAGE = `teach brief [--topic WORDS] [--roadmap ID] [--limit N] [--project DIR]
teach search WORDS [--project DIR]
teach where --project DIR [--new TOPIC/NN-SLUG]
teach new --project DIR --new TOPIC/NN-SLUG
teach check EXERCISE
teach finish EXERCISE
teach verdict pass|retry --exercise DIR --message TEXT
teach roadmap list | show ID | create --file F | edit ID --version N --file OPS`;
const SKIP = new Set(['node_modules', '.git', '.venv', 'venv', '__pycache__', 'dist', 'build', 'target', '.cache', '.grade']);
const SET = 'teaching-exercises';
const LEVELS = ['intro', 'core', 'stretch'];
const KINDS = ['milestone', 'topic', 'skill'];
const ROADMAP_ID = /^[a-z0-9-]{1,40}$/;
const NODE_ID = /^[a-z0-9-]+(\.[a-z0-9-]+)*$/;
const CARD_NODE = /^[a-z0-9-]{1,40}(\.[a-z0-9-]{1,40}){1,7}$/;
const EXIT = { usage: 2, nothing: 3, stale: 4 };

class Stop extends Error { constructor(code, message) { super(message); this.code = code; } }
const stop = (message, code = EXIT.usage) => { throw new Stop(code, message); };
const say = (line = '') => console.log(line);
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };
const readText = (p) => { try { return readFileSync(p, 'utf8'); } catch { return null; } };
const entries = (p) => { try { return readdirSync(p, { withFileTypes: true }); } catch { return []; } };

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

const configHome = () => process.env.GH_MD_EDITOR_HOME
  ? path.join(process.env.GH_MD_EDITOR_HOME, 'config')
  : path.join(process.env.XDG_CONFIG_HOME || path.join(homedir(), '.config'), 'gh-md-editor');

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
  const root = readJson(path.join(exercise, '.grade', 'root.json'), null);
  if (root?.root && path.isAbsolute(root.root)) return path.join(root.root, root.within || '');
  const holder = path.resolve(exercise, '../../..');
  const tmp = path.dirname(holder);
  return /^\d{8}$/.test(path.basename(holder)) && path.basename(tmp) === 'tmp' ? path.dirname(tmp) : holder;
}

/** Every teaching-exercises folder below `start`. */
function setsBelow(start, depth = 8) {
  if (path.basename(start) === SET) return [start];
  if (depth === 0) return [];
  return entries(start).filter((e) => e.isDirectory() && !SKIP.has(e.name)).flatMap((e) => setsBelow(path.join(start, e.name), depth - 1));
}

function readExercise(dir) {
  let card = null;
  try { card = JSON.parse(readText(path.join(dir, '.grade', 'lesson.json')) ?? 'null'); } catch { /* `teach check` reports it */ }
  const rows = (readText(path.join(dir, '.grade', 'attempts.jsonl')) ?? '').split('\n').flatMap((line) => {
    try { const row = JSON.parse(line); return row?.event === 'graded' ? [row] : []; } catch { return []; }
  }).sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  const passes = rows.filter((r) => r.verdict === 'pass').map((r) => String(r.ts));
  return {
    dir, card: isObject(card) ? card : {}, passes, tries: rows.length,
    name: path.relative(path.resolve(dir, '../..'), dir),
    level: LEVELS.includes(card?.difficulty) ? card.difficulty : 'core',
    firstTry: rows[0]?.verdict === 'pass', last: String(rows.at(-1)?.ts ?? ''),
  };
}

/** Exercises in this project, in ~/dev/exercises, and those gh-md-editor has opened. */
function allExercises(project) {
  const dirs = [project, path.join(homedir(), 'dev', 'exercises')].flatMap((p) => setsBelow(p))
    .flatMap((set) => entries(set).filter((t) => t.isDirectory()).flatMap((topic) => entries(path.join(set, topic.name))
      .filter((e) => e.isDirectory()).map((e) => path.join(set, topic.name, e.name))));
  const records = path.join(configHome(), 'exercises');
  for (const { name } of entries(records)) {
    if (!/^[0-9a-f]{16}\.json$/.test(name)) continue;
    try { dirs.push(JSON.parse(readText(path.join(records, name))).path); } catch { /* not ours to repair */ }
  }
  const real = dirs.filter((d) => typeof d === 'string' && isDir(path.join(d, '.grade'))).map((d) => realpathSync(d));
  return [...new Set(real)].map(readExercise);
}

/** Mastered: 2 exercises passed, on 2 days, one of them above intro. */
const isSolid = (list) => {
  const passed = list.filter((e) => e.passes.length);
  return passed.length >= 2 && new Set(passed.map((e) => e.passes[0].slice(0, 10))).size >= 2 && passed.some((e) => e.level !== 'intro');
};

function pace(exercises) {
  const recent = exercises.filter((e) => e.tries).sort((a, b) => b.last.localeCompare(a.last)).slice(0, 6);
  const rate = recent.length ? recent.filter((e) => e.firstTry).length / recent.length : 0;
  const shift = recent.length < 4 ? 0 : rate > 0.85 ? 1 : rate < 0.7 ? -1 : 0;
  return { recent: recent.length, rate: Math.round(rate * 100), aim: recent.length ? LEVELS[1 + shift] : 'intro' };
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

/** Each node with its state: solid, passed, learning, new, claimed or skip. */
function nodeStates(roadmap, exercises) {
  const progress = readJson(path.join(roadmapDir(), `progress-${roadmap.id}.json`), {});
  return roadmap.nodes.map((node) => {
    const mine = exercises.filter((e) => [e.card.nodes ?? []].flat().includes(node.id)
      || [e.card.skills ?? []].flat().some((s) => (node.aliases ?? []).includes(s)));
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
const exerciseLine = (e) => {
  const result = e.passes.length ? `passed ${e.passes[0].slice(0, 10)}` : e.tries ? `${e.tries} tries, no pass` : 'not started';
  return `${e.name} (${e.level}, ${result}): ${e.card.pattern ?? 'no card'}  ${e.dir}`;
};
function section(title, lines, limit) {
  if (!lines.length) return;
  say(title);
  for (const line of lines.slice(0, limit)) say(`  ${line}`);
  if (lines.length > limit) say(`  (${lines.length - limit} more)`);
}

function brief(opt) {
  const limit = opt.limit === undefined ? 8 : Number(opt.limit);
  if (!Number.isInteger(limit) || limit < 1) stop('--limit must be a whole number above 0');
  const words = wordsOf(opt.topic);
  const exercises = allExercises(projectOf(path.resolve(opt.project ?? '.')));
  const roadmaps = opt.roadmap ? [loadRoadmap(opt.roadmap)] : allRoadmaps();
  if (!exercises.length && !roadmaps.length) { say('nothing yet: no exercises and no roadmap. aim: intro'); return EXIT.nothing; }
  const nodes = roadmaps.flatMap((r) => nodeStates(r, exercises));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const proven = (id) => ['solid', 'passed', 'skip'].includes(byId.get(id)?.state);
  const open = (n) => !proven(n.id) && n.kind !== 'milestone';
  const near = best(nodes, words, nodeText);
  const gaps = [...new Set(near.flatMap((n) => n.prereqs ?? []))].filter((id) => byId.has(id) && !proven(id)).map((id) => byId.get(id));
  const nodeLine = (n) => `${n.id} [${n.state}]: ${n.title}`;
  const p = pace(exercises);
  say(`${exercises.length} exercises, ${exercises.filter((e) => e.passes.length).length} passed; roadmaps: ${roadmaps.map((r) => r.id).join(', ') || 'none'}`);
  say(p.recent ? `PACE first try ${p.rate}% over the last ${p.recent}` : 'PACE nothing graded yet');
  say(`aim: ${p.aim}`);
  section('SUGGEST', near.filter((n) => open(n) && (n.prereqs ?? []).every(proven)).map(nodeLine), limit);
  section('GAPS (a prerequisite with no pass)', gaps.map(nodeLine), limit);
  section('SOLID', nodes.filter((n) => n.state === 'solid').map(nodeLine), limit);
  section('PRACTICING', nodes.filter((n) => n.state === 'passed').map(nodeLine), limit);
  section('STRUGGLES', exercises.filter((e) => e.tries >= 3 && !e.passes.length).map(exerciseLine), limit);
  section('PASSED', exercises.filter((e) => e.passes.length).sort((a, b) => b.last.localeCompare(a.last)).map(exerciseLine), limit);
  section('NEAR', best(exercises, words, exerciseText).map(exerciseLine), limit);
  section('IDS', near.map(nodeLine), limit * 3);
  return 0;
}

function search(opt, args) {
  const words = wordsOf(args.join(' '));
  if (!words.length) stop('search needs a word');
  const exercises = allExercises(projectOf(path.resolve(opt.project ?? '.')));
  const foundExercises = best(exercises, words, exerciseText);
  const foundNodes = best(allRoadmaps().flatMap((r) => nodeStates(r, exercises)), words, nodeText);
  section('EXERCISES', foundExercises.map(exerciseLine), 12);
  section('ROADMAP', foundNodes.map((n) => `${n.id} [${n.state}]: ${n.title}`), 12);
  if (foundExercises.length || foundNodes.length) return 0;
  say('nothing found');
  return EXIT.nothing;
}

function where(opt) {
  const project = projectOf(path.resolve(opt.project ?? '.'));
  const now = new Date();
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('');
  const folder = path.join(project, 'tmp', day, SET);
  say(`project: ${project}`);
  say(`folder: ${folder}`);
  const git = (...args) => { try { return execFileSync('git', ['-C', project, ...args], { stdio: ['ignore', 'pipe', 'ignore'] }) || true; } catch { return null; } };
  if (git('rev-parse', '--git-dir') && !git('check-ignore', '-q', path.join(folder, 'x'))) say('git: NOT ignored, a commit could pick the exercises up. Ask before adding tmp/ to .gitignore.');
  if (opt.new === undefined) return 0;
  if (!/^[a-z0-9][a-z0-9-]*\/\d\d-[a-z0-9-]+$/.test(opt.new)) stop('--new must look like topic/01-short-name');
  const taken = allExercises(project).find((e) => e.name === opt.new);
  say(taken ? `taken: ${taken.dir}` : `free: ${path.join(folder, opt.new)}`);
  return 0;
}

const filesBelow = (dir) => (isDir(dir) ? entries(dir).flatMap((e) => (e.isDirectory() ? filesBelow(path.join(dir, e.name)) : [path.join(dir, e.name)])) : [dir]);
const codeLines = (text) => (text ?? '').split('\n').map((l) => l.trim().replace(/\s+/g, ' ')).filter((l) => l.length > 11 && !/^(#|\/\/|--|"""|import |from )/.test(l));

function cardProblems(file) {
  let card;
  try { card = JSON.parse(readText(file)); } catch (e) { return [`.grade/lesson.json is not valid JSON: ${e.message}`]; }
  if (!isObject(card)) return ['.grade/lesson.json is not an object'];
  const out = [];
  const limits = { principle: 280, pattern: 280 };
  for (const [key, max] of Object.entries(limits)) if (typeof card[key] !== 'string' || !card[key].trim() || card[key].length > max) out.push(`lesson.json: ${key} must be 1 to ${max} characters`);
  if (card.origin?.story?.length > 500) out.push('lesson.json: origin.story is over 500 characters');
  if (!LEVELS.includes(card.difficulty)) out.push('lesson.json: difficulty must be intro, core or stretch');
  if (!Number.isInteger(card.minutes) || card.minutes < 1 || card.minutes > 240) out.push('lesson.json: minutes must be a whole number from 1 to 240');
  const listOk = (key, max, ok) => card[key] === undefined || (Array.isArray(card[key]) && card[key].length <= max && card[key].every((v) => typeof v === 'string' && ok(v)));
  if (!listOk('prerequisites', 6, (v) => v.length <= 120)) out.push('lesson.json: prerequisites must be at most 6 short texts');
  if (!listOk('tags', 8, (v) => /^[a-z0-9-]{1,32}$/.test(v))) out.push('lesson.json: tags must be at most 8 lowercase words');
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
  for (const file of ['README.md', '.grade/task.md', '.grade/prompt.md', '.grade/lesson.json']) if (!readText(at(file))?.trim()) out.push(`${file} is missing or empty`);
  if (existsSync(at('.grade/lesson.json'))) out.push(...cardProblems(at('.grade/lesson.json')));
  if (existsSync(at('.grade/attempts.jsonl'))) out.push('.grade/attempts.jsonl exists before the first try');

  const readme = readText(at('README.md')) ?? '';
  const entry = /^\W*Entrypoint\W*:\W*([^\s`*]+)/m.exec(readme)?.[1] ?? /^\W*Entrypoint\W*:\W*([^\s`*]+)/m.exec(readText(at('.grade/task.md')) ?? '')?.[1];
  if (!entry) out.push('no "Entrypoint:" line names the file to edit');
  else if (!existsSync(at(entry))) out.push(`the Entrypoint file ${entry} does not exist`);

  const solutions = entries(at('.grade')).filter((e) => /^solution(\.|$)/.test(e.name)).flatMap((e) => filesBelow(at('.grade', e.name)));
  if (!solutions.length) out.push('.grade/solution.* is missing');
  const starters = filesBelow(at('.grade/starter')).filter((f) => existsSync(f));
  if (!starters.length) out.push('.grade/starter/ is missing or empty');
  for (const file of starters) {
    const name = path.relative(at('.grade/starter'), file);
    if (readText(file) !== readText(at(name))) out.push(`.grade/starter/${name} differs from ${name}`);
  }
  const given = new Set(starters.filter((f) => !f.endsWith('.md')).flatMap((f) => codeLines(readText(f))));
  const shown = readme.replace(/\s+/g, ' ');
  for (const line of new Set(solutions.flatMap((f) => codeLines(readText(f))))) if (!given.has(line) && shown.includes(line)) out.push(`README.md shows a line of the solution: ${line}`);

  if (!out.length) { say('ok'); return 0; }
  for (const problem of out) say(`- ${problem}`);
  return 1;
}

function create(opt) {
  const project = projectOf(path.resolve(opt.project ?? '.'));
  if (!opt.new) stop('new needs --new topic/01-short-name');
  const code = where(opt);
  if (allExercises(project).some((e) => e.name === opt.new)) return 1;
  const now = new Date();
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0'));
  const dir = path.join(project, 'tmp', day.join(''), SET, opt.new);
  if (existsSync(dir)) stop(`${dir} exists already`);
  mkdirSync(path.join(dir, '.grade'), { recursive: true });
  cpSync(path.join(import.meta.dirname, '..', 'grader-prompt.md'), path.join(dir, '.grade', 'prompt.md'));
  say(`made: ${dir}`);
  say(`createdAt: ${day.join('-')}`);
  let remote = '';
  try { remote = execFileSync('git', ['-C', project, 'remote', 'get-url', 'origin'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* no remote */ }
  const repo = /[/:]([^/:]+\/[^/]+?)(?:\.git)?\/?$/.exec(remote)?.[1];
  say(repo ? `repo: ${repo}` : 'repo: none, leave it out of the card');
  return code;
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
      const entry = /^\W*Entrypoint\W*:\W*([^\s`*]+)/m.exec(readText(path.join(dir, 'README.md')) ?? '')?.[1] ?? 'ex.py';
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
  const starter = path.join(dir, '.grade', 'starter');
  rmSync(starter, { recursive: true, force: true });
  copyVisible(dir, starter);
  let bad = false;
  if (existsSync(path.join(dir, '.grade', 'check.py')) && entries(path.join(dir, '.grade')).some((e) => /^solution(\.|$)/.test(e.name))) {
    const before = runCheck(dir, false);
    if (before.ok) { bad = true; say('- the starting files already pass check.py, so there is nothing to learn'); }
    else say(`the starting files fail; is this the reason the challenge names?\n${before.out}`);
    const after = runCheck(dir, true);
    if (!after.ok) { bad = true; say(`- your solution does not pass check.py:\n${after.out}`); }
  } else say('no check.py: run the starting files (must fail) and your solution (must pass) yourself');
  const code = check([dir]);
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
  brief: ['topic', 'roadmap', 'limit', 'project'], search: ['project'], where: ['project', 'new'],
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
    if (rest[++i] === undefined) stop(`--${key} needs a value`);
    opt[key] = rest[i];
  }
  return { brief, search, where, new: create, check: (_, a) => check(a), finish: (_, a) => finish(a), verdict, roadmap }[command](opt, args);
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) {
  console.error(`teach: ${e.message}`);
  process.exitCode = e instanceof Stop ? e.code : 1;
}
