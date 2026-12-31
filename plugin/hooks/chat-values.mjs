// The link address and the exercise a chat was started with, also after Claude Code moved
// the conversation to another process.
//
// `/fork` and the agent view continue a conversation in a session of Claude Code's daemon.
// That one has a new id and the environment of whichever terminal started the daemon, so
// its TEACH_IDE_* variables can be missing or belong to another chat. A session started in
// a terminal therefore saves its values, and one run by the daemon reads those of the
// nearest session its transcript says it is derived from.
//
// CLAUDE_JOB_DIR tells the two apart. It is not documented: Claude Code 2.1.358 sets it to
// a folder named after the first part of the session id, in daemon sessions only. If that
// changes, a session counts as started in a terminal and uses its environment, except that
// values already saved for it are kept when they may be better: see `keepsSaved`.

import { closeSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { inside, realPath } from './exercise-root.mjs';

const SAVED = join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'teach-ide', 'chats'); // run.sh looks here too
const DAY_MS = 864e5;
const MAX_AGE_MS = 60 * DAY_MS;
const TRANSCRIPT_START = 256 << 10; // the record is among the first rows
const SESSION_ID = /^[\w-]{8,100}$/;

const text = (value) => (typeof value === 'string' ? value : '');
const savedFile = (sid) => join(SAVED, `${sid}.json`);

/** Does Claude Code's daemon run this session? Its variables are then not this chat's own. */
export function runByDaemon(sid) {
  const job = basename(process.env.CLAUDE_JOB_DIR || '');
  return job.length >= 8 && text(sid).startsWith(job);
}

function readSaved(sid) {
  if (!SESSION_ID.test(text(sid))) return null;
  try {
    const { base, exercise, inherited } = JSON.parse(readFileSync(savedFile(sid), 'utf8'));
    return text(base) ? { base, exercise: text(exercise), inherited: inherited === true } : null;
  } catch { return null; }
}

/**
 * Does a session that does not look like the daemon's still keep its saved values?
 * Claude Code 2.1.358 also sets CLAUDE_CODE_SESSION_ATTENDED: 1 in a terminal, 0 in the
 * daemon. In a terminal the environment is right, also for a fork resumed in another
 * editor window. Without that variable the two look the same, and a fork keeps what it
 * inherited: links that open the window it came from are better than another chat's.
 */
function keepsSaved(saved) {
  const attended = process.env.CLAUDE_CODE_SESSION_ATTENDED;
  return attended === '0' || (attended !== '1' && saved.inherited);
}

/** Saves values for a session. An empty one never replaces a saved one. */
function save(sid, values) {
  if (!values.base || !SESSION_ID.test(text(sid))) return;
  try {
    const old = readSaved(sid);
    const next = { base: values.base, exercise: values.exercise || old?.exercise || '', inherited: values.inherited === true };
    const isSame = old && old.base === next.base && old.exercise === next.exercise && old.inherited === next.inherited;
    if (isSame && Date.now() - statSync(savedFile(sid)).mtimeMs < DAY_MS) return;
    mkdirSync(SAVED, { recursive: true });
    const draft = `${savedFile(sid)}.${process.pid}`;
    writeFileSync(draft, JSON.stringify(next));
    renameSync(draft, savedFile(sid));
  } catch { /* a fork of this chat then has only its environment */ }
}

/** The sessions a transcript says it continues, nearest first. */
function ancestors(sid, transcript) {
  let start = '';
  try {
    const file = openSync(transcript, 'r');
    try {
      const buffer = Buffer.alloc(TRANSCRIPT_START);
      start = buffer.toString('utf8', 0, readSync(file, buffer, 0, TRANSCRIPT_START, 0));
    } finally { closeSync(file); }
  } catch { return []; }
  for (const row of start.split('\n').reverse()) {
    if (!row.includes('"derived-from"')) continue;
    try {
      const record = JSON.parse(row);
      if (record.type !== 'derived-from' || !Array.isArray(record.sessions)) continue;
      return record.sessions.map((session) => session?.id).filter((id) => id && id !== sid).reverse();
    } catch { /* cut off or malformed */ }
  }
  return [];
}

/** {base, exercise} for the session of a hook event; '' for what is not known. */
export function chatValues(event) {
  const sid = text(event.session_id);
  const own = { base: process.env.TEACH_IDE_LINK_BASE || '', exercise: process.env.TEACH_IDE_EXERCISE_DIR || '' };
  const saved = readSaved(sid);
  if (!runByDaemon(sid)) {
    if (saved && keepsSaved(saved)) return saved;
    // A job folder of another session: the variables came through some other chat, so keep them out of the files.
    if (!process.env.CLAUDE_JOB_DIR) save(sid, own);
    return own;
  }
  if (saved) return saved;
  for (const id of ancestors(sid, text(event.transcript_path))) {
    const found = readSaved(id);
    if (!found) continue;
    save(sid, { ...found, inherited: true }); // for the next replies, and for a fork of this fork
    return found;
  }
  const folder = own.exercise && realPath(own.exercise);
  const cwd = realPath(event.cwd || process.cwd());
  return { base: own.base, exercise: folder && (cwd === folder || inside(cwd, folder)) ? own.exercise : '' };
}

/** Drops the values of chats nobody opened for a long time. */
export function sweepChats() {
  let names = [];
  try { names = readdirSync(SAVED); } catch { return; }
  for (const name of names) {
    const path = join(SAVED, name);
    try { if (Date.now() - statSync(path).mtimeMs > MAX_AGE_MS) rmSync(path, { force: true }); } catch { /* gone */ }
  }
}
