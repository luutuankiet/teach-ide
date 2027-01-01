// Turns code references in Claude's replies into links that open in the editor.
//
// MessageDisplay hook, started by run.sh only where the teach-ide extension set
// TEACH_IDE_LINK_BASE: in its chats and in the editor's own terminals, and in their forks.
// At SessionStart it only saves what a fork will need (chat-values.mjs). It changes what is
// shown, never the transcript. A plain path (`src/app.py:22`, `/etc/hosts`), a
// file name only one file has, and a symbol in backticks with one definition
// become links to <base>?path=<absolute path>&line=N&endLine=M.
//
// Things that fail with no error message, so keep them in mind:
// - Claude Code gives every MessageDisplay hook the same original text and keeps
//   ONE replacement. Another plugin's display hook can therefore hide these
//   links on a batch both change. All display changes of this plugin belong in
//   this file, never in a second hook.
// - A message arrives in batches of whole lines. Batches run as separate
//   processes at the same time, so a code block opened in one batch is known to
//   the next only through a small state file.
// - Nothing inside a code block can be a link; it would show as raw markdown.
// - Under tmux, links need tmux 3.4 and `terminal-features xterm*:hyperlinks`.
//
// Any failure prints nothing, which shows the original text.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, extname, isAbsolute, join, normalize } from 'node:path';
import { chatValues, sweepChats } from './chat-values.mjs';
import { exerciseRoot, findRepo, gitRoot, inside, isDir, newPlace, projectFolders, readMoves, readRoot, realPath } from './exercise-root.mjs';

let BASE = ''; // set once, at the end of this file
const STATE = join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'teach-ide', 'links');
const WAIT_MS = 2500;
const STATE_MAX_AGE_MS = 3600_000;
const MAX_SYMBOLS = 8;
const MAX_WALK_FILES = 2000;
const MAX_FILE_BYTES = 2_000_000;
const SKIP_DIRS = new Set(['node_modules', '__pycache__', 'venv']);

// ---------- where to look ----------

class Workspace {
  constructor(cwd, chatExercise) {
    this.moves = null;
    this.oldCwd = cwd;
    this.cwd = isDir(cwd) ? cwd : this.moved([cwd]) || cwd;
    const repo = gitRoot(this.cwd);
    const exercise = chatExercise || exerciseRoot(this.cwd, repo);
    this.exercise = exercise && isDir(exercise) ? exercise : null;
    const origin = this.exercise && readRoot(this.exercise);
    this.outer = this.exercise ? (origin ? findRepo(origin, repo) : repo) : null;
    this.root = this.exercise || repo || this.cwd;
    this.projects = this.outer && origin ? projectFolders(this.outer, origin.within) : [];
    this.scopes = this.outer ? [this.root, this.outer] : [this.root]; // best first
    this.fileLists = new Map();
  }

  moved(paths) {
    this.moves ??= readMoves();
    for (const path of paths) {
      const found = newPlace(path, this.moves);
      if (found) return found;
    }
    return null;
  }

  /** Folders between cwd and the outermost scope: a nested session names files from its project. */
  foldersBetween() {
    const top = realPath(this.scopes.at(-1));
    const out = [];
    for (let at = dirname(realPath(this.cwd)); inside(at, top); at = dirname(at)) out.push(at);
    return out;
  }

  resolvePath(ref) {
    const path = ref.startsWith('~/') ? join(homedir(), ref.slice(2)) : ref;
    if (isAbsolute(path)) return existsSync(path) ? path : this.moved([path]);
    const bases = [this.root, this.cwd, ...this.scopes.slice(1)];
    if (!/^\.\.?\//.test(path)) bases.push(...this.foldersBetween(), ...this.projects);
    if (this.oldCwd !== this.cwd) bases.push(this.oldCwd);
    const paths = bases.map((base) => normalize(join(base, path)));
    return paths.find((candidate) => existsSync(candidate)) || this.moved(paths);
  }

  /** Git lists a repository; an exercise is often gitignored, so it is read from disk. */
  usesGit(scope) { return scope !== this.exercise && existsSync(join(scope, '.git')); }

  files(scope) {
    if (!this.fileLists.has(scope)) {
      const listed = this.usesGit(scope)
        ? git(scope, ['ls-files', '-co', '--exclude-standard']).split('\n').filter(Boolean)
        : walkFiles(scope);
      this.fileLists.set(scope, listed);
    }
    return this.fileLists.get(scope);
  }

  /** A bare file name counts only when exactly one file of a scope has it. */
  resolveBare(name) {
    for (const scope of this.scopes) {
      const hits = this.files(scope).filter((file) => file === name || file.endsWith(`/${name}`));
      if (hits.length) return hits.length === 1 ? join(scope, hits[0]) : null;
    }
    return null;
  }

  /** Map of name to {path, line}, for names with exactly one definition in the
   * first scope that defines them at all. */
  resolveSymbols(names) {
    const found = new Map();
    let left = names;
    for (const scope of this.scopes) {
      if (!left.length) break;
      const hits = this.definitions(left, scope);
      for (const name of left) {
        const places = new Map(hits.filter((hit) => hit.name === name).map((hit) => [`${realPath(hit.path)}:${hit.line}`, hit]));
        if (places.size) found.set(name, places.size === 1 ? [...places.values()][0] : null);
      }
      left = left.filter((name) => !found.has(name));
    }
    return found;
  }

  definitions(names, scope) {
    const keyword = '(def|class|function|const|let|var|type|interface)';
    const either = names.join('|');
    const pattern = new RegExp(`^\\s*(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?${keyword}\\s+(${either})(?!\\w)`);
    if (!this.usesGit(scope)) return searchFiles(pattern, scope, this.files(scope));
    const space = '[[:space:]]'; // \s and \b are not portable in git grep
    const posix = `^${space}*(export${space}+)?(default${space}+)?(async${space}+)?${keyword}${space}+(${either})([^[:alnum:]_]|$)`;
    return git(scope, ['grep', '-I', '-n', '-z', '--untracked', '-E', posix]).split('\n').flatMap((row) => {
      const [path, line, text = ''] = row.split('\0');
      const match = pattern.exec(text);
      return match ? [{ name: match[2], path: join(scope, path), line: Number(line) }] : [];
    });
  }
}

function git(folder, args) {
  const run = spawnSync('git', ['-c', 'core.quotePath=false', '-C', folder, ...args],
    { encoding: 'utf8', timeout: 2000, maxBuffer: 32 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
  return run.stdout || '';
}

/** Files under top without hidden and generated folders; empty when there are
 * too many, because "only one file has this name" can then not be known. */
function walkFiles(top) {
  const out = [];
  const folders = ['']; let at;
  while ((at = folders.shift()) !== undefined) {
    let entries;
    try { entries = readdirSync(join(top, at), { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      const path = join(at, entry.name);
      if (!entry.isDirectory()) out.push(path);
      else if (!entry.name.startsWith('.') && !SKIP_DIRS.has(entry.name)) folders.push(path);
    }
    if (out.length > MAX_WALK_FILES || folders.length > MAX_WALK_FILES) return [];
  }
  return out;
}

function readLines(path) {
  try {
    if (statSync(path).size > MAX_FILE_BYTES) return [];
    return readFileSync(path, 'utf8').split('\n');
  } catch { return []; }
}

function searchFiles(pattern, top, files) {
  return files.flatMap((file) => readLines(join(top, file)).flatMap((text, i) => {
    const match = pattern.exec(text);
    return match ? [{ name: match[2], path: join(top, file), line: i + 1 }] : [];
  }));
}

// ---------- how long a definition is ----------

const BRACE_EXT = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.go', '.java', '.c', '.h', '.cc', '.cpp',
  '.hpp', '.cs', '.rs', '.kt', '.swift', '.scala', '.php']);

function definitionEnd(path, line) {
  const lines = readLines(path);
  if (line > lines.length) return line;
  const ext = extname(path).toLowerCase();
  if (BRACE_EXT.has(ext)) return braceEnd(lines, line) || indentEnd(lines, line, line);
  const bodyFrom = ext === '.py' || ext === '.pyi' ? signatureEnd(lines, line) : line;
  return indentEnd(lines, line, bodyFrom);
}

/** The line where the brackets opened on `line` are closed: a Python signature can span lines. */
function signatureEnd(lines, line) {
  let depth = 0;
  for (let i = line - 1; i < lines.length; i++) {
    const code = lines[i].replace(/"[^"]*"|'[^']*'/g, '').replace(/#.*/, '');
    for (const c of code) depth += '([{'.includes(c) ? 1 : ')]}'.includes(c) ? -1 : 0;
    if (depth <= 0) return i + 1;
  }
  return line;
}

function indentEnd(lines, line, bodyFrom) {
  const indent = (text) => text.length - text.trimStart().length;
  let end = bodyFrom;
  for (let i = bodyFrom; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    if (indent(lines[i]) <= indent(lines[line - 1])) break;
    end = i + 1;
  }
  return end;
}

/** The line closing the first `{` at or after `line`, skipping strings and comments. */
function braceEnd(lines, line) {
  let depth = 0, seen = false, inComment = false;
  for (let i = line - 1; i < lines.length; i++) {
    const row = lines[i];
    let quote = '';
    for (let j = 0; j < row.length; j++) {
      const c = row[j];
      if (inComment) {
        if (row.startsWith('*/', j)) { inComment = false; j++; }
      } else if (quote) {
        if (c === '\\') j++;
        else if (c === quote) quote = '';
      } else if (row.startsWith('//', j)) break;
      else if (row.startsWith('/*', j)) { inComment = true; j++; }
      else if ('"\'`'.includes(c)) quote = c;
      else if (c === '{') { depth++; seen = true; }
      else if (c === '}') { depth--; if (seen && depth === 0) return i + 1; }
      else if (c === ';' && !seen) return i + 1; // a one-line declaration
    }
  }
  return 0;
}

// ---------- rewriting text ----------

const PROTECTED = /\[(?:\\.|[^\]\\\n])*\]\([^)\n]*\)|<[a-z]+:\/\/[^>\n]*>|\b[a-z][a-z0-9+.-]*:\/\/\S+/g;
const CODE = /`([^`\n]+)`/g;
const PATH_SOURCE = String.raw`((?:~\/|\/|\.\/|\.\.\/)?(?:\.?[\w@+-][\w.@+-]*\/)*\.?[\w@+-][\w.@+-]*\/?)(?::(\d+)(?:-(\d+))?)?`;
const PATH = new RegExp(String.raw`(?<![\w/.~-])` + PATH_SOURCE, 'g');
const WHOLE_PATH = new RegExp(`^${PATH_SOURCE}$`);
const SYMBOL = /^([A-Za-z_]\w*)(?:\(\))?$/;

/** A slash, or a dotted name such as `main.py`; plain words never match. */
const looksLikePath = (text) => (text.includes('/') && text.replace(/\/+$/, '').length > 1) || /\.[A-Za-z]\w*$/.test(text);
/** `main` is usually prose; `main()`, `to_records` and `Reader` are code. */
const looksLikeCode = (text) => text.endsWith('()') || /[_A-Z0-9]/.test(text);

/** Percent-encodes brackets too: a `)` would end the markdown link early. */
const encode = (text) => encodeURIComponent(text).replace(/[()'*!]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

// Brackets end a label early, and `__init__.py` would show as a bold "init.py".
const MARKUP = /[[\]*]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu;

function link(label, path, line, endLine) {
  const lines = line ? `&line=${line}${endLine && Number(endLine) > Number(line) ? `&endLine=${endLine}` : ''}` : '';
  return `[${label.replace(MARKUP, '\\$&')}](${BASE}?path=${encode(path)}${lines})`;
}

function linkFile(space, ref, line, endLine, label) {
  const path = space.resolvePath(ref) || (ref.includes('/') ? null : space.resolveBare(ref));
  return path && !isDir(path) ? link(label, path, line, endLine) : null;
}

/** Applies `change` to matches of `pattern` and `other` to the text between them. */
function mapParts(text, pattern, change, other) {
  let out = '', last = 0;
  for (const match of text.matchAll(pattern)) {
    out += other(text.slice(last, match.index)) + change(match);
    last = match.index + match[0].length;
  }
  return out + other(text.slice(last));
}

function rewritePlain(space, text) {
  return text.replace(PATH, (whole, ref, line, endLine) => {
    const clean = ref.replace(/\.+$/, ''); // the full stop of a sentence
    if (!looksLikePath(clean)) return whole;
    const label = clean + whole.slice(ref.length);
    const got = linkFile(space, clean, line, endLine, label);
    return got ? got + ref.slice(clean.length) : whole;
  });
}

// A name with spaces is only recognisable when it fills the backticks and exists.
const SPACED_PATH = /^(.{1,400}?)(?::(\d+)(?:-(\d+))?)?$/;

function rewriteCode(space, whole, inner, symbols) {
  const path = WHOLE_PATH.exec(inner);
  if (path && looksLikePath(path[1])) {
    const got = linkFile(space, path[1], path[2], path[3], inner);
    if (got) return got;
  }
  const spaced = inner.includes('/') && inner.includes(' ') && SPACED_PATH.exec(inner);
  if (spaced) {
    const got = linkFile(space, spaced[1], spaced[2], spaced[3], inner);
    if (got) return got;
  }
  const hit = looksLikeCode(inner) && symbols.get(SYMBOL.exec(inner)?.[1]);
  return hit ? link(inner, hit.path, hit.line, definitionEnd(hit.path, hit.line)) : whole;
}

const rewriteLine = (space, line, symbols) => mapParts(line, PROTECTED, (match) => match[0],
  (free) => mapParts(free, CODE, (match) => rewriteCode(space, match[0], match[1], symbols),
    (plain) => rewritePlain(space, plain)));

function symbolNames(lines) {
  const names = new Set();
  for (const line of lines) {
    for (const [, inner] of line.replace(PROTECTED, ' ').matchAll(CODE)) {
      const name = SYMBOL.exec(inner)?.[1];
      if (name && name.length > 2 && looksLikeCode(inner)) names.add(name);
    }
  }
  return [...names].slice(0, MAX_SYMBOLS);
}

// ---------- code blocks, across batches ----------

// Any indent: replies often indent code blocks inside list items.
const FENCE = /^[ \t]*(`{3,}|~{3,})(.*)$/;

/** Indexes of the lines outside code blocks; `state.open` carries over to the next batch. */
function proseLines(state, lines) {
  const prose = [];
  lines.forEach((line, i) => {
    const text = line.trim();
    if (state.open) {
      const closes = text.length >= state.open.length && text === state.open[0].repeat(text.length);
      if (closes) state.open = '';
      return;
    }
    const fence = FENCE.exec(line);
    if (fence && !(fence[1][0] === '`' && fence[2].includes('`'))) state.open = fence[1];
    else prose.push(i);
  });
  return prose;
}

const safe = (value) => String(value || 'none').replace(/[^\w-]/g, '_').slice(0, 100);
const stateFile = (ev, index) => join(STATE, `${safe(ev.session_id)}.${safe(ev.message_id)}.${index}.json`);
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Drops state left by messages whose last batch never came. */
function sweep() {
  let names = [];
  try { names = readdirSync(STATE); } catch { return; }
  for (const name of names) {
    const path = join(STATE, name);
    try { if (Date.now() - statSync(path).mtimeMs > STATE_MAX_AGE_MS) rmSync(path, { force: true }); } catch { /* gone */ }
  }
}

/** The state the batch before left, or null when it never came: the batch is then shown as it is. */
function takeState(ev, index) {
  if (index === 0) return { open: '' };
  const path = stateFile(ev, index - 1);
  for (const deadline = Date.now() + WAIT_MS; Date.now() < deadline; pause(20)) {
    let text;
    try { text = readFileSync(path, 'utf8'); } catch { continue; }
    rmSync(path, { force: true });
    try { const state = JSON.parse(text); return state.lost ? null : state; } catch { return null; }
  }
  return null;
}

function putState(ev, index, state) {
  if (ev.final) return;
  mkdirSync(STATE, { recursive: true });
  const path = stateFile(ev, index);
  writeFileSync(`${path}.${process.pid}`, JSON.stringify(state || { lost: true }));
  renameSync(`${path}.${process.pid}`, path);
}

function display(ev, exercise) {
  const text = ev.delta || '';
  const index = ev.index || 0;
  if (index === 0) sweep();
  const state = takeState(ev, index);
  const lines = text.split('\n');
  const prose = state ? proseLines(state, lines) : [];
  putState(ev, index, state); // before the slow part: the next batch is waiting
  if (!state || !text.trim()) return text;
  const space = new Workspace(ev.cwd || process.cwd(), exercise);
  const symbols = space.resolveSymbols(symbolNames(prose.map((i) => lines[i])));
  for (const i of prose) lines[i] = rewriteLine(space, lines[i], symbols);
  return lines.join('\n');
}

try {
  const ev = JSON.parse(readFileSync(0, 'utf8'));
  const { base, exercise } = chatValues(ev);
  BASE = base;
  if (ev.hook_event_name === 'SessionStart') sweepChats();
  if (BASE && ev.hook_event_name === 'MessageDisplay') {
    const shown = display(ev, exercise);
    if (shown !== (ev.delta || '')) {
      process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'MessageDisplay', displayContent: shown } }));
    }
  }
} catch { /* the original text shows instead */ }
