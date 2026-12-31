// SessionStart hook. Gives an exercise chat the instructions of the repository
// the exercise was made for, and the note the extension left for it.
//
// An exercise kept outside its repository has none of the repository's CLAUDE.md
// files above it, so Claude Code loads none. When the exercise names its
// repository in `.grade/root.json`, this adds the repository and project paths,
// the command that loads the skills too, and the text a session inside the
// repository starts with: CLAUDE.md, CLAUDE.local.md and .claude/rules of each
// folder from the top down to the project, with their `@` imports. A rule with
// `paths:` is left out, because Claude Code loads it only for a matching file.
// On any error it prints nothing.
//
// Claude Code replaces a hook string over 10,000 characters with a file path and
// a short preview, so the text is cut to stay below that and says what was cut:
// https://code.claude.com/docs/en/hooks

import { appendFileSync, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { chatValues, runByDaemon } from './chat-values.mjs';
import { exerciseRoot, findRepo, gitRoot, inside, projectFolders, readRoot, realPath } from './exercise-root.mjs';

const LIMIT = 9_900; // JavaScript counts a string as Claude Code does: an emoji is two
const CUT_ROOM = 600; // kept free for the line naming what was cut
const CUT_LINE = 'The rest of this note was cut for length.';
const MAX_DEPTH = 5;
const MAX_FILE_BYTES = 200_000;
const FRONTMATTER = /^---\r?\n([\s\S]*?\n)?---[ \t]*(?:\r?\n|$)/;
const WORKTREE = /^gitdir: (.+)\/\.git\/worktrees\//;
const FENCED = /^\s*(```|~~~)[\s\S]*?^\s*\1/gm;
const INLINE_CODE = /`[^`\n]*`/g;
const IMPORT = /(?<=^|\s)@([^\s@]+)/g;

/** The longest start of text that fits in room, never half an emoji. */
const clip = (text, room) => text.slice(0, Math.max(room, 0)).replace(/[\uD800-\uDBFF]$/, '');
const atOrInside = (path, folder) => path === folder || inside(path, folder);
const shellQuote = (word) => (/^[\w@%+=:,./-]+$/.test(word) ? word : `'${word.replaceAll("'", `'"'"'`)}'`);

function isFile(path) {
  try { return statSync(path).isFile(); } catch { return false; }
}

function readText(path) {
  try {
    const info = statSync(path);
    return info.isFile() && info.size <= MAX_FILE_BYTES ? readFileSync(path, 'utf8').trim() : null;
  } catch { return null; }
}

/** Existing files a memory file imports with `@path`, outside code. */
function importsOf(text, folder) {
  const prose = text.replace(FENCED, '').replace(INLINE_CODE, '');
  const found = [];
  for (const [, ref] of prose.matchAll(IMPORT)) {
    const paths = [ref, ref.replace(/[.,;:)]+$/, '')]
      .map((name) => realPath(resolve(folder, name.replace(/^~(?=\/)/, homedir()))));
    const path = paths.find(isFile);
    if (path) found.push(path);
  }
  return found;
}

/** [{path, text}] of a file and its imports, only inside `top`, each once. */
function collect(file, top, seen, { depth = 0, rule = false } = {}) {
  const path = realPath(file);
  if (seen.has(path) || depth > MAX_DEPTH || !inside(path, top)) return [];
  let text = readText(path);
  const header = text && rule ? FRONTMATTER.exec(text) : null;
  if (header) {
    if (/^paths\s*:/m.test(header[1] || '')) return [];
    text = text.slice(header[0].length).trim();
  }
  if (!text) return [];
  seen.add(path);
  const imported = importsOf(text, dirname(path));
  return [{ path, text }, ...imported.flatMap((next) => collect(next, top, seen, { depth: depth + 1 }))];
}

/** The folders above folder, nearest first, without the filesystem root. */
function parents(folder) {
  const out = [];
  for (let at = dirname(folder); at !== dirname(at); at = dirname(at)) out.push(at);
  return out;
}

/** The folder's .claude, or null for the person's own, which loads in every session. */
function claudeFolder(folder) {
  const own = join(folder, '.claude');
  const user = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
  return realPath(own) === realPath(user) ? null : own;
}

/** The CLAUDE files a folder can have, in the order Claude Code reads them. */
function claudeFiles(folder) {
  const own = claudeFolder(folder);
  return {
    shared: [join(folder, 'CLAUDE.md'), ...(own ? [join(own, 'CLAUDE.md')] : [])],
    local: join(folder, 'CLAUDE.local.md'),
  };
}

function ruleFiles(folder) {
  const own = claudeFolder(folder);
  if (!own) return [];
  try {
    return readdirSync(join(own, 'rules'), { recursive: true })
      .filter((name) => name.endsWith('.md')).sort().map((name) => join(own, 'rules', name));
  } catch { return []; }
}

/** The checkout a git worktree belongs to, when the worktree lies inside it. */
function checkoutAround(repo) {
  const link = WORKTREE.exec(readText(join(repo, '.git')) || '');
  return link && inside(repo, link[1]) ? link[1] : null;
}

/** What a session inside the repository starts with and one in the exercise does not. */
function instructions(repo, projects, exercise) {
  const above = parents(repo).filter((folder) => !inside(exercise, folder)).reverse();
  const down = [...above, repo, ...[...projects].reverse()];
  const topOf = (folder) => (above.includes(folder) ? folder : repo);
  const checkout = checkoutAround(repo);
  const seen = new Set();
  const files = [];
  for (const folder of down) {
    const { shared, local } = claudeFiles(folder);
    // A worktree has its own copy of what its checkout has in git.
    const isCopied = checkout && above.includes(folder) && atOrInside(folder, checkout);
    if (!isCopied) {
      for (const path of shared) files.push(...collect(path, topOf(folder), seen));
      for (const path of ruleFiles(folder)) files.push(...collect(path, topOf(folder), seen, { rule: true }));
    }
    files.push(...collect(local, topOf(folder), seen));
  }
  // Claude Code reads AGENTS.md only when no folder on its way up has a CLAUDE file.
  const hasClaudeFile = [...projects, repo, ...parents(repo)].some((folder) => {
    const { shared, local } = claudeFiles(folder);
    return [...shared, local].some((path) => existsSync(path));
  });
  if (!hasClaudeFile) {
    for (const folder of down) files.push(...collect(join(folder, 'AGENTS.md'), topOf(folder), seen));
  }
  return files;
}

/** The command that loads the repository's instructions, rules and skills natively. */
function startCommand(repo, projects) {
  const extra = projects.filter((folder) => ['CLAUDE.md', '.claude'].some((name) => existsSync(join(folder, name))));
  const flags = [repo, ...extra.reverse()].map((folder) => shellQuote(`--add-dir=${folder}`));
  return ['CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1', 'claude', ...flags].join(' ');
}

/** The files' text within room, then one line naming what is missing. */
function fit(files, repo, room) {
  let out = '';
  const cut = [];
  for (const { path, text } of files) {
    const title = `\nContents of ${path}:\n\n`;
    const left = room - out.length - title.length - 1;
    const isWhole = !cut.length && left >= text.length;
    if (!isWhole) cut.push(relative(repo, path));
    if (isWhole || (cut.length === 1 && left >= 200)) out += `${title}${clip(text, left)}\n`;
  }
  if (!cut.length) return out;
  const names = `\nCut for length, read these in the repo before changing its code: ${cut.join(', ')}`;
  return out + (names.length < CUT_ROOM - 100 ? names : `${clip(names, CUT_ROOM - 110)} ...`);
}

/** The repository's text for a chat about the exercise at `folder`, or ''. */
function repoContext(folder, cwd, limit) {
  const around = gitRoot(folder);
  const exercise = exerciseRoot(folder, around);
  const origin = exercise && readRoot(exercise);
  if (!origin?.root) return '';
  const found = findRepo(origin, around);
  if (!found) {
    return `The exercise in ${exercise} was made for the repo ${origin.root}, which is no `
      + 'longer there. Its instructions and code are not available in this session.';
  }
  const repo = realPath(found);
  // Claude Code already reads the CLAUDE.md files above the folder it runs in.
  if (inside(realPath(exercise), repo) || atOrInside(realPath(cwd), repo)) return '';

  const projects = projectFolders(repo, origin.within);
  const head = `The exercise in ${exercise} lives outside the repo it was made for.\n`
    + `Repo: ${repo}\nProject: ${projects[0] || repo}\n`
    + "The repo's skills are not loaded in this session. To load them, start it from "
    + `the exercise folder with:\n${startCommand(repo, projects)}\n`;
  const files = instructions(repo, projects, realPath(exercise));
  if (!files.length) return head;
  const intro = "\nThe repo's instructions follow. They apply to work on its code.\n";
  return head + intro + fit(files, repo, limit - CUT_ROOM - head.length - intro.length);
}

/** The extension's note, for a chat that starts or resumes. The extension sets it only when
 *  the learner opens the chat about an exercise, so a plain resume later brings no note.
 *  After a resume it lands below the old conversation, where it overrides older instructions. */
function chatNote(source) {
  const note = (process.env.TEACH_IDE_CHAT_NOTE || '').trim();
  if (!note || !['startup', 'resume'].includes(source)) return '';
  return note.length <= LIMIT ? note : `${clip(note, LIMIT - CUT_LINE.length - 1)}\n${CUT_LINE}`;
}

/** Keep the note out of the agent's shells, so a `claude` started there does not get it. */
function forgetNote() {
  const path = process.env.CLAUDE_ENV_FILE;
  if (!path || !process.env.TEACH_IDE_CHAT_NOTE) return;
  try { appendFileSync(path, 'unset TEACH_IDE_CHAT_NOTE\n'); } catch { /* the note still arrives */ }
}

try {
  const event = JSON.parse(readFileSync(0, 'utf8'));
  forgetNote();
  // In a session of Claude Code's daemon the note was meant for another chat.
  const note = runByDaemon(event.session_id) ? '' : chatNote(event.source);
  const folder = chatValues(event).exercise;
  let repoText = '';
  try {
    if (folder) repoText = repoContext(folder, event.cwd || process.cwd(), LIMIT - note.length - 2);
  } catch { /* the note must arrive whatever the repository looks like */ }
  const text = clip([note, repoText].filter(Boolean).join('\n\n'), LIMIT);
  if (text) {
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text },
    }));
  }
} catch { /* a chat must start whatever happens here */ }
