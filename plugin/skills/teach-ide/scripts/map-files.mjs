// What makes a roadmap, or a file of gh-md-editor's `map/` folder, usable. Each check answers with
// the first thing wrong, by position and never by title, or null. The rules for `map/` are
// gh-md-editor's own: it refuses a file that breaks one.
import { isObject } from './learner-core.mjs';

const MAX_LIST = 20_000;
const MAX_ITEMS = 5000;
const MAX_OFFSET = 1e6;
const EDGE_KINDS = ['in', 'trains', 'shows', 'needs', 'route'];
const NODE_KINDS = ['milestone', 'topic', 'skill'];
const NUMBERS = ['hold', 'center', 'repel', 'link', 'linkDistance', 'nodeSize', 'linkThickness', 'labelZoom'];
const SWITCHES = ['showPrinciples', 'showGuesses', 'onlyMatches', 'practiceColours'];
const SOURCES = ['node', 'roadmap', 'set', 'custom'];
const SESSION_ID = /^[A-Za-z0-9_-]{1,80}$/;

const isText = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;
const isId = (v) => isText(v, 500) && v !== '__proto__';
const isTime = (v) => isText(v, 40) && !Number.isNaN(Date.parse(v));
const isTexts = (v) => v === undefined || (Array.isArray(v) && v.every((t) => typeof t === 'string'));
const isOptionalText = (v) => v === undefined || typeof v === 'string';
const isOptional = (v, isGood) => v === undefined || v === null || isGood(v);

// ---------- roadmaps and the skill map ----------

function nodeProblem(n) {
  if (!isObject(n) || !isId(n.id) || !isText(n.title, 1000)) return 'needs an id and a title';
  if (!NODE_KINDS.includes(n.kind)) return 'its kind must be milestone, topic or skill';
  if (!Number.isFinite(n.order)) return 'its order must be a number';
  return [n.prereqs, n.aliases, n.tags].every(isTexts) ? null : 'prereqs, aliases and tags must be lists of text';
}

export function roadmapProblem(r) {
  if (!isId(r.id) || !isText(r.title, 1000)) return 'needs an id and a title';
  if (!Array.isArray(r.nodes)) return 'nodes must be a list';
  for (const [i, node] of r.nodes.entries()) {
    const wrong = nodeProblem(node);
    if (wrong) return `node ${i + 1}: ${wrong}`;
  }
  const parentOf = new Map(r.nodes.map((n) => [n.id, n.parent]));
  if (parentOf.size !== r.nodes.length) return 'a node id appears twice';
  const goesRound = (id) => {
    const seen = new Set();
    for (let at = id; at !== undefined && at !== null; at = parentOf.get(at)) { if (seen.has(at)) return true; seen.add(at); }
    return false;
  };
  return r.nodes.some((n) => goesRound(n.id)) ? 'the parents go round in a circle' : null;
}

// ---------- map/state.json ----------

const isPin = (p) => isObject(p) && isId(p.parent) && [p.dx, p.dy].every((v) => Number.isFinite(v) && Math.abs(v) <= MAX_OFFSET);
const isRemoval = (r) => isObject(r) && isId(r.from) && isId(r.to) && (r.kind === undefined || EDGE_KINDS.includes(r.kind));
// Unknown settings pass: a newer gh-md-editor may have saved them.
const isSetting = ([key, v]) => (NUMBERS.includes(key) ? Number.isFinite(v) : !SWITCHES.includes(key) || typeof v === 'boolean');

export function stateProblem(s) {
  if (s.version !== 1) return 'has a version this teach-ide does not know';
  if (!isObject(s.pins) || !Object.values(s.pins).every(isPin)) return 'has a bad pin';
  if (!isObject(s.settings) || !Object.entries(s.settings).every(isSetting)) return 'has a bad setting';
  const o = s.overrides;
  const isGood = isObject(o) && o.version === 1 && Array.isArray(o.remove) && o.remove.every(isRemoval) && isObject(o.main) && Object.values(o.main).every(isId);
  return isGood ? null : 'has a bad correction';
}

// ---------- map/guesses.json ----------

const isPair = (l) => isId(l.from) && isId(l.to) && l.from !== l.to;
const isConfidence = (v) => v === undefined || Number.isFinite(v) || ['high', 'medium', 'low'].includes(v);
const GUESS_CHECKS = {
  links: (l) => isPair(l) && EDGE_KINDS.includes(l.kind) && (l.main === undefined || typeof l.main === 'boolean') && isConfidence(l.confidence) && isOptionalText(l.reason),
  writtenMain: isPair,
  proposedSkills: (s) => isId(s.id) && typeof s.title === 'string' && (s.role === undefined || ['area', 'skill'].includes(s.role))
    && (s.parent === undefined || isId(s.parent)) && isOptionalText(s.blurb) && isOptionalText(s.why),
  principles: (p) => isId(p.id) && typeof p.title === 'string' && isOptionalText(p.blurb),
  unplaced: (u) => isId(u.id) && isOptionalText(u.why),
};

export function guessesProblem(g) {
  if (g.version !== 1) return 'has a version this teach-ide does not know';
  if (!Array.isArray(g.links)) return 'links must be a list';
  for (const [name, isGood] of Object.entries(GUESS_CHECKS)) {
    const list = g[name] ?? [];
    if (!Array.isArray(list) || list.length > MAX_LIST) return `${name} must be a list of at most ${MAX_LIST}`;
    const bad = list.findIndex((entry) => !isObject(entry) || !isGood(entry));
    if (bad !== -1) return `${name}: entry ${bad + 1} is not valid`;
  }
  return null;
}

// ---------- map/focus.json ----------

const isItems = (v) => Array.isArray(v) && v.length <= MAX_ITEMS && v.every((i) => isText(i, 500) && i.startsWith('ex:'));
const isSource = (s) => isObject(s) && SOURCES.includes(s.kind) && (s.id === null || isText(s.id, 500))
  && (s.kind !== 'set' || (s.id !== null && !s.id.includes('/')));
const isMaker = (by) => isObject(by) && by.kind === 'agent' && isText(by.name, 80) && !/[\\/]/.test(by.name) && Object.keys(by).length === 2;
const isConcept = (c) => isObject(c) && (c.node === null || isText(c.node, 500)) && isText(c.title, 300)
  && typeof c.why === 'string' && c.why.length <= 300 && isItems(c.items);

export function sessionProblem(id, s) {
  if (!SESSION_ID.test(id) || !isObject(s) || s.id !== id) return 'its id is not valid';
  if (!isText(s.title, 300)) return 'its title must be 1 to 300 characters';
  if (!isSource(s.source)) return 'its source is not valid';
  if (!isItems(s.items)) return 'its items must be ids like ex:<folder>/<name>';
  if (!isTime(s.createdAt) || !isTime(s.updatedAt) || (s.endedAt !== null && !isTime(s.endedAt))) return 'one of its times is not valid';
  if (typeof s.notes !== 'string' || s.notes.length > 20_000 || (s.notesAt !== null && !isTime(s.notesAt))) return 'its notes are not valid';
  const isPlan = isOptional(s.purpose, (v) => isText(v, 1000)) && isOptional(s.query, (v) => isText(v, 1000)) && isOptional(s.by, isMaker)
    && isOptional(s.partOf, (v) => typeof v === 'string' && SESSION_ID.test(v) && v !== id)
    && isOptional(s.concepts, (v) => Array.isArray(v) && v.length <= 50 && v.every(isConcept));
  return isPlan ? null : 'its plan is not valid';
}

/** The file as a whole. Its sessions are checked one by one with `sessionProblem`. */
export function focusProblem(f) {
  if (f.version !== 1) return 'has a version this teach-ide does not know';
  if (!isObject(f.sessions)) return 'sessions must be an object';
  return f.active === null || (typeof f.active === 'string' && SESSION_ID.test(f.active)) ? null : 'has a bad active session';
}
