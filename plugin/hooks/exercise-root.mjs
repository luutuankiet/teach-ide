// Which repository an exercise was made for, and where a moved exercise went.
// This is the only code in the plugin that knows the format of
// `.grade/root.json` and of `exercise-moves/moved.json`.

import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, normalize, relative, sep } from 'node:path';

const KNOWN_VERSION = 1;
const MAX_MOVES_BYTES = 1_000_000;
const MAX_HOPS = 4; // an exercise moved again before its first entry was updated

export const isDir = (path) => { try { return statSync(path).isDirectory(); } catch { return false; } };
export const realPath = (path) => { try { return realpathSync(path); } catch { return path; } };
export const inside = (path, folder) => path.startsWith(folder.replace(/\/+$/, '') + '/');
const readJson = (path) => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; } };
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function gitRoot(path) {
  let at = isDir(path) ? path : dirname(path);
  while (at !== dirname(at)) {
    if (existsSync(join(at, '.git'))) return at;
    at = dirname(at);
  }
  return null;
}

/** The nearest folder at or above cwd, below the repository, that holds `.grade/`. */
export function exerciseRoot(cwd, repo) {
  let at = cwd;
  while (at !== repo && at !== dirname(at)) {
    if (isDir(join(at, '.grade'))) return at;
    at = dirname(at);
  }
  return null;
}

/** {root, within, remote} as clean strings, or null when missing, broken or of an unknown version. */
export function readRoot(exercise) {
  const got = readJson(join(exercise, '.grade', 'root.json'));
  if (!isObject(got) || got.version !== KNOWN_VERSION) return null;
  const [root, within, remote] = [got.root || '', got.within || '', got.remote || ''];
  if (![root, within, remote].every((value) => typeof value === 'string')) return null;
  if (root && !isAbsolute(root)) return null;
  const clean = within ? normalize(within).replace(/\/+$/, '') : '';
  const escapes = clean === '.' || isAbsolute(clean) || clean.split(sep)[0] === '..';
  return { root: root.replace(/\/+$/, ''), within: escapes ? '' : clean, remote };
}

/** The address without user and password, which the root file never holds. */
const plainRemote = (url) => url.trim().replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/@]*@/, '$1');

/** The origin address, read from the config file: a `git` call per neighbour is too slow for a display hook. */
function remoteOf(repo) {
  let text;
  try { text = readFileSync(join(repo, '.git', 'config'), 'utf8'); } catch { return null; }
  let inOrigin = false;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('[')) inOrigin = line.startsWith('[remote "origin"]');
    const url = inOrigin && /^\s*url\s*=\s*(.+)$/.exec(line);
    if (url) return plainRemote(url[1]);
  }
  return null;
}

/** The repository a root file names, or null when it is gone. A renamed one is
 * found by its remote; two matches are a guess, so neither is used. */
export function findRepo(origin, around = null) {
  const { root } = origin;
  const remote = plainRemote(origin.remote);
  if (!root) return null;
  if (existsSync(join(root, '.git')) || (!remote && isDir(root))) return root;
  if (!remote) return null;
  if (around && remoteOf(around) === remote) return around;
  let names;
  try { names = readdirSync(dirname(root)).sort(); } catch { return null; }
  const same = names.map((name) => join(dirname(root), name)).filter((folder) => remoteOf(folder) === remote);
  return same.length === 1 ? same[0] : null;
}

/** The project folder and those above it, nearest first, without the repository itself. */
export function projectFolders(repo, within) {
  const parts = within ? within.split(sep) : [];
  return parts.map((_, i) => join(repo, ...parts.slice(0, parts.length - i))).filter(isDir);
}

/** The settings folder shared with gh-md-editor, found the way its server finds it. */
export function configHome() {
  const home = process.env.GH_MD_EDITOR_HOME;
  if (home) return join(home, 'config');
  return join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'gh-md-editor');
}

/** Map of old folder to new folder; empty when the file is missing, broken or huge.
 * Whole sets move, so parent folders count too while both paths end in the same name. */
export function readMoves() {
  const path = join(configHome(), 'exercise-moves', 'moved.json');
  try {
    const info = statSync(path);
    if (!info.isFile() || info.size > MAX_MOVES_BYTES) return new Map();
  } catch { return new Map(); }
  const got = readJson(path);
  if (!isObject(got) || got.version !== KNOWN_VERSION || !isObject(got.moved)) return new Map();
  const exercises = new Map();
  for (const [from, to] of Object.entries(got.moved)) {
    const target = isObject(to) && !to.deleted ? to.path : null;
    if (typeof target !== 'string' || target.includes('\0')) continue;
    if (isAbsolute(from) && isAbsolute(target)) exercises.set(from, target);
  }
  const moves = new Map(exercises);
  for (let [from, to] of exercises) {
    while (basename(from) && basename(from) === basename(to)) {
      from = dirname(from);
      to = dirname(to);
      if (basename(from) === basename(to) && !moves.has(from)) moves.set(from, to);
    }
  }
  return moves;
}

/** The real path of something that may be gone: its nearest existing parent decides. */
function realOfGone(path) {
  let at = path;
  while (!existsSync(at) && at !== dirname(at)) at = dirname(at);
  return join(realPath(at), relative(at, path));
}

/** The existing path that `path`, which is gone, has now, or null. */
export function newPlace(path, moves) {
  if (!moves.size) return null;
  let at = realOfGone(path);
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    let from = at;
    while (!moves.has(from)) {
      if (from === dirname(from)) return null;
      from = dirname(from);
    }
    at = join(moves.get(from), relative(from, at));
    if (existsSync(at)) return at;
  }
  return null;
}
