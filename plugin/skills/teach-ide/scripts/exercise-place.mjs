// Where exercises live: one shared folder for this plugin, the teach-ide
// extension and gh-md-editor. The folder is the setting `exercises.home` in
// gh-md-editor's settings file, or ~/dev/exercises. None of the three needs
// another to be installed. The layout and checks match gh-md-editor's
// server/exercise-place.mjs: change them there too, or the tools disagree.
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { accessSync, chmodSync, constants, existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { configHome, readRoot } from '../../../hooks/exercise-root.mjs';

export const SET = 'teaching-exercises';
export const HOME_KEY = 'exercises.home';
export const DEFAULT_HOME = '~/dev/exercises';
const NO_REPO = '_no-repo';
/** Folder names an exercise scan passes over. */
export const SKIP = new Set(['node_modules', '.git', '.venv', 'venv', '__pycache__', 'dist', 'build', 'target', '.cache']);

export const under = (abs, folder) => abs === folder || abs.startsWith(folder + path.sep);

/** `abs` with its links resolved, also when its last folders do not exist yet. */
export function realish(abs) {
  for (let dir = abs; ; dir = path.dirname(dir)) {
    try { return path.join(realpathSync(dir), path.relative(dir, abs)); } catch { /* try the folder above */ }
    if (dir === path.dirname(dir)) return abs;
  }
}

// ---------- the settings file ----------

export const settingsFile = () => path.join(configHome(), 'settings.json');

/** Index just past the string, comment or single character at `i`. */
function tokenEnd(text, i) {
  if (text[i] === '"') {
    let end = i + 1;
    while (end < text.length && text[end] !== '"') end += text[end] === '\\' ? 2 : 1;
    return end + 1;
  }
  const close = text.startsWith('//', i) ? '\n' : text.startsWith('/*', i) ? '*/' : null;
  if (!close) return i + 1;
  const at = text.indexOf(close, i + 2);
  return at === -1 ? text.length : at + (close === '\n' ? 0 : 2);
}
const isComment = (text, i) => text.startsWith('//', i) || text.startsWith('/*', i);

/** The file may hold comments and trailing commas. Comments become spaces, so places stay the same. */
function blankComments(text) {
  let out = '';
  for (let i = 0, end; i < text.length; i = end) {
    end = tokenEnd(text, i);
    out += isComment(text, i) ? text.slice(i, end).replace(/[^\r\n]/g, ' ') : text.slice(i, end);
  }
  return out;
}
/** A comma before a closing bracket goes, but never one inside a string. */
const dropTrailingCommas = (plain) => plain.replace(/"(?:\\.|[^"\\])*"|,(?=\s*[}\]])/g, (m) => (m === ',' ? '' : m));

function parseSettings(text) {
  if (!text.trim()) return {};
  let value;
  // The parser's own message quotes the file, which can hold secrets.
  try { value = JSON.parse(dropTrailingCommas(blankComments(text))); } catch { throw new Error('it is not valid JSON'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('it is not a JSON object');
  return value;
}

/** {settings, problem}. A file that cannot be read counts as empty, as it does in gh-md-editor. */
export function readSettings() {
  try { return { settings: parseSettings(readFileSync(settingsFile(), 'utf8')), problem: null }; } catch (e) {
    return { settings: {}, problem: e.code === 'ENOENT' ? null : `${settingsFile()} cannot be read; check its commas and quotes` };
  }
}

/** The text with one top-level key set and every other byte kept. */
export function withSetting(text, key, value) {
  const before = parseSettings(text);
  const entry = `${JSON.stringify(key)}: ${JSON.stringify(value)}`;
  const plain = blankComments(text);
  const open = plain.indexOf('{');
  let next;
  if (open === -1) next = `{\n    ${entry}\n}\n`;
  else {
    let depth = 0;
    let place = null; // the value of the last such key, the one that counts
    for (let i = open, end; i < plain.length; i = end) {
      end = tokenEnd(plain, i);
      if ('{['.includes(plain[i])) depth++;
      else if ('}]'.includes(plain[i])) depth--;
      const colon = depth === 1 && plain[i] === '"' && /^\s*:\s*/.exec(plain.slice(end));
      if (!colon) continue;
      const from = end + colon[0].length;
      const isKey = JSON.parse(plain.slice(i, end)) === key;
      if (isKey) place = { from, to: valueEnd(plain, from) };
      end = isKey ? place.to : from;
    }
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const comma = Object.keys(before).length ? ',' : '';
    const indent = /\n([ \t]+)"/.exec(plain)?.[1] ?? '    ';
    const rest = text.slice(open + 1);
    next = place ? text.slice(0, place.from) + JSON.stringify(value) + text.slice(place.to)
      : `${text.slice(0, open + 1)}${eol}${indent}${entry}${comma}${/^[ \t]*\r?\n/.test(rest) ? '' : eol}${rest}`;
  }
  if (!isDeepStrictEqual(parseSettings(next), { ...before, [key]: value })) throw new Error(`${settingsFile()} could not be changed safely`);
  return next;
}

function valueEnd(plain, from) {
  if (plain[from] === '"') return tokenEnd(plain, from);
  let depth = 0;
  for (let i = from; i < plain.length; i = tokenEnd(plain, i)) {
    if (depth === 0 && /[\s,}\]]/.test(plain[i])) return i;
    if ('{['.includes(plain[i])) depth++;
    else if ('}]'.includes(plain[i]) && --depth === 0) return i + 1;
  }
  return plain.length;
}

/** Saves the shared folder. Throws, with a message to show, when the folder or the file is not usable. */
export function saveHome(value) {
  const { settings, problem } = readSettings();
  const error = problem ?? checkHome(value, settings).error;
  if (error) throw new Error(error);
  const file = realish(settingsFile());
  const read = () => { try { return readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return ''; throw e; } };
  mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${randomUUID()}.tmp`;
  try {
    // gh-md-editor may save another setting at the same time: start again from its text.
    for (let tries = 0; tries < 5; tries++) {
      const text = read();
      writeFileSync(temp, withSetting(text, HOME_KEY, value), { mode: 0o600 });
      chmodSync(temp, 0o600); // the file can hold secrets
      if (read() === text) { renameSync(temp, file); return; }
    }
    throw new Error(`${file} keeps changing; try again`);
  } finally { rmSync(temp, { force: true }); }
}

// ---------- the shared folder ----------

const expand = (text, homeDir) => (text === '~' || text.startsWith('~/') ? path.join(homeDir, text.slice(1)) : text);

/** {home, error, warning} for a value of the setting; an empty one means the default. Creates nothing. */
export function locateHome(value, settings) {
  const homeDir = homedir();
  const no = (error) => ({ home: null, error, warning: null });
  if (value !== undefined && value !== null && typeof value !== 'string') return no('the exercise folder must be text');
  const full = expand(value?.trim() || DEFAULT_HOME, homeDir);
  if (!path.isAbsolute(full)) return no('use a full path, or one that starts with ~/');
  const home = realish(path.resolve(full));
  if (home === path.parse(home).root) return no('the exercise folder cannot be /');
  if (home === realish(homeDir)) return no('the exercise folder cannot be your home folder itself');
  if (home.split(path.sep).includes(SET)) return no(`the exercise folder cannot be inside a ${SET} folder`);
  if (ignoredFolders(settings).some((f) => under(home, f))) return no('that folder is in the ignored exercise folders');
  try { if (!statSync(home).isDirectory()) return no('that path is a file'); } catch { /* made on the first write */ }
  let warning = home.split(path.sep).includes('tmp') ? 'this folder is inside a folder named tmp' : null;
  for (let dir = home; !warning && dir !== path.dirname(dir); dir = path.dirname(dir)) {
    if (existsSync(path.join(dir, '.git'))) warning = 'this folder is inside a git repo';
  }
  return { home, error: null, warning };
}

/** The setting `exercises.ignoredFolders`: folders whose exercises no list shows. */
export function ignoredFolders(settings) {
  const list = Array.isArray(settings['exercises.ignoredFolders']) ? settings['exercises.ignoredFolders'] : [];
  const full = list.filter((v) => typeof v === 'string').map((v) => expand(v.trim(), homedir())).filter((v) => path.isAbsolute(v)).map((v) => path.resolve(v));
  return full.filter((v) => v !== path.parse(v).root).flatMap((v) => [v, realish(v)]);
}

/** As locateHome, and the folder, or the nearest one above it, must be writable. */
export function checkHome(value, settings = {}) {
  const found = locateHome(value, settings);
  if (found.error) return found;
  let dir = found.home;
  while (!existsSync(dir) && dir !== path.dirname(dir)) dir = path.dirname(dir);
  try { accessSync(dir, constants.W_OK | constants.X_OK); } catch { return { home: null, error: `cannot write to ${dir}`, warning: null }; }
  return found;
}

/** The practice space of `gh-md-editor demo` has no shared folder: its exercises stay in it. */
const isDemo = () => !!process.env.GH_MD_EDITOR_HOME && existsSync(path.join(process.env.GH_MD_EDITOR_HOME, '..', '.gmd-demo'));

/** The shared folder to read from. A bad setting gives the default; null in a practice space. */
export function homeFolder(settings = readSettings().settings) {
  return isDemo() ? null : locateHome(settings[HOME_KEY], settings).home ?? locateHome(undefined, {}).home;
}

// ---------- the project ----------

const git = (cwd, args) => new Promise((done) => {
  execFile('git', ['-C', cwd, ...args], { timeout: 5000 }, (error, out) => done(error ? null : out.trim()));
});

/** An address without its user and password. `git@host:org/repo` holds no secret and is kept. */
function cleanRemote(url) {
  try {
    const u = new URL(url);
    if (!u.host) return url;
    u.username = '';
    u.password = '';
    return u.href;
  } catch { return url; }
}

/** {root, within, remote?}: the main checkout for a linked worktree, the folder itself outside git. */
export async function repoOf(project) {
  const real = realish(project);
  const top = await git(real, ['rev-parse', '--show-toplevel']);
  if (!top) return { root: real, within: '' };
  const common = await git(real, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  const root = common && path.basename(common) === '.git' ? path.dirname(common) : top;
  const remote = await git(real, ['remote', 'get-url', 'origin']);
  return { root, within: path.relative(top, real), ...(remote ? { remote: cleanRemote(remote) } : {}) };
}

// A mirrored folder may not have a name that a scan passes over or reads as something else.
const mirrorName = (name) => {
  if (name.startsWith('.')) return `_${name.slice(1)}`;
  return SKIP.has(name) || name === 'tmp' || name === SET ? `${name}_` : name;
};

/** The folder a project gets in the shared folder. For people to read: tools use root.json. */
export function mirrorOf(project, home) {
  const base = path.dirname(home);
  const homeDir = realish(homedir());
  const names = (rel) => rel.split(path.sep).filter(Boolean).map(mirrorName);
  if (!project || project === base || under(project, home)) return NO_REPO;
  if (under(project, base)) return path.join(...names(path.relative(base, project)));
  if (under(project, homeDir)) return path.join('_home', ...names(path.relative(homeDir, project)));
  return path.join('_root', ...names(project));
}

export function today(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('');
}

/** {folder, warning}: where a new exercise for this project goes. Throws when the setting is wrong. */
export async function folderForNew(project) {
  if (isDemo()) return { folder: path.join(project, 'tmp', today(), SET), warning: null };
  const { settings, problem } = readSettings();
  const { home, error, warning } = checkHome(settings[HOME_KEY], settings);
  if (error) throw new Error(`setting ${HOME_KEY} in ${settingsFile()}: ${error}`);
  const repo = await repoOf(project);
  const mirror = mirrorOf(path.join(repo.root, repo.within), home);
  return { folder: path.join(home, mirror, today(), SET), warning: problem ? `${problem}, so the default folder is used` : warning };
}

/** Writes `.grade/root.json`, which says what project an exercise was made for. */
export async function writeRoot(exercise, project) {
  const home = homeFolder();
  const repo = await repoOf(project);
  const known = !home || mirrorOf(path.join(repo.root, repo.within), home) !== NO_REPO;
  const root = { version: 1, ...(known ? repo : { root: '', within: '' }) };
  const file = path.join(exercise, '.grade', 'root.json');
  mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${randomUUID()}.tmp`;
  writeFileSync(temp, `${JSON.stringify(root, null, 2)}\n`, { mode: 0o600 });
  renameSync(temp, file);
  if (home && root.root) linkPackages(realish(exercise), repo, home);
  return root;
}

/** Lets an exercise import its project's node_modules: a link at the same level of the mirror. */
function linkPackages(exercise, repo, home) {
  for (let dir = path.join(repo.root, repo.within); under(dir, repo.root); dir = path.dirname(dir)) {
    const target = path.join(dir, 'node_modules');
    const mirror = mirrorOf(dir, home);
    const level = path.join(home, mirror);
    if (mirror !== NO_REPO && under(exercise, level) && existsSync(target)) linkTo(target, path.join(level, 'node_modules'));
    if (dir === path.dirname(dir)) break;
  }
}

function linkTo(target, link) {
  const now = lstatSync(link, { throwIfNoEntry: false });
  if (now && !now.isSymbolicLink()) return; // a real folder is never replaced
  const want = path.relative(path.dirname(link), target);
  if (now && readlinkSync(link) === want) return;
  const temp = `${link}.${process.pid}.${randomUUID()}.tmp`;
  symlinkSync(want, temp);
  renameSync(temp, link);
}

/** The folder an exercise was made for, or null when it is in the shared folder and names none. */
export function madeFor(exercise, home = homeFolder()) {
  const root = readRoot(exercise);
  if (root?.root) return path.join(root.root, root.within);
  if (home && under(exercise, home)) return null;
  const holder = path.resolve(exercise, '../../..');
  const tmp = path.dirname(holder);
  return /^\d{8}$/.test(path.basename(holder)) && path.basename(tmp) === 'tmp' ? path.dirname(tmp) : holder;
}
