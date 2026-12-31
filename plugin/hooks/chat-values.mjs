// The link address and the exercise a chat was started with, also after Claude Code moved
// the conversation to another process.
//
// `/fork` and the agent view continue a conversation in a session of Claude Code's daemon.
// That one has a new id and the environment of whichever terminal started the daemon, so
// its TEACH_IDE_* variables can be missing or belong to another chat. A session started in
// a terminal therefore saves its values, and one run by the daemon reads those of the
// nearest session it continues that has some: see `ancestors`.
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
const TRANSCRIPT_START = 256 << 10; // copied rows and the record come first
const SESSION_ID = /^[\w-]{8,100}$/;

const text = (value) => (typeof value === 'string' ? value : '');
const savedFile = (sid) => join(SAVED, `${sid}.json`);

/** Does Claude Code's daemon run this session? Its variables are then not this chat's own. */
export function runByDaemon(sid) {
  const job = basename(process.env.CLAUDE_JOB_DIR || '');
  return job.length >= 8 && text(sid).startsWith(job);
}

/**
 * Is this session the daemon's in any way? `/clear` starts a new id in the same process,
 * which keeps the job folder of the session it was started for.
 */
export function inDaemon(sid) {
  return runByDaemon(sid) || Boolean(process.env.CLAUDE_JOB_DIR && process.env.CLAUDE_CODE_SESSION_ATTENDED === '0');
}

/** The session the job folder was made for, when values are saved for it. */
export function jobSession() {
  const job = basename(process.env.CLAUDE_JOB_DIR || '');
  if (job.length < 8) return '';
  try { return (readdirSync(SAVED).find((name) => name.startsWith(job) && name.endsWith('.json')) || '').slice(0, -5); } catch { return ''; }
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

/**
 * The session the daemon says this one came from; '' outside the daemon. It is known
 * before the transcript names anyone: `/fork` writes forkParentSessionId, and the left
 * arrow, which moves a chat to the agent view, writes movedFromSessionId.
 */
export function cameFrom(sid) {
  if (!runByDaemon(sid)) return '';
  try {
    const job = JSON.parse(readFileSync(join(process.env.CLAUDE_JOB_DIR, 'state.json'), 'utf8'));
    return text(job.forkParentSessionId) || text(job.movedFromSessionId);
  } catch { return ''; }
}

/**
 * The sessions this one continues, nearest first. None of this is documented, and
 * Claude Code 2.1.358 does not write the "derived-from" row for everyone, so all three
 * sources count: the daemon's record, that row, and the rows copied from the parent,
 * which keep the parent's id as session_id.
 */
function ancestors(sid, transcript) {
  let start = '';
  try {
    const file = openSync(transcript, 'r');
    try {
      const buffer = Buffer.alloc(TRANSCRIPT_START);
      start = buffer.toString('utf8', 0, readSync(file, buffer, 0, TRANSCRIPT_START, 0));
    } finally { closeSync(file); }
  } catch { /* not written yet */ }
  let derived = [];
  const copied = [];
  for (const line of start.split('\n').reverse()) {
    if (!line.includes('"derived-from"') && !line.includes('"session_id"')) continue;
    try {
      const row = JSON.parse(line);
      if (row.type !== 'derived-from') copied.push(text(row.session_id));
      else if (!derived.length && Array.isArray(row.sessions)) derived = row.sessions.map((session) => text(session?.id)).reverse();
    } catch { /* cut off or malformed */ }
  }
  return [...new Set([cameFrom(sid), ...derived, ...copied])].filter((id) => id && id !== sid);
}

/** {base, exercise} for the session of a hook event; '' for what is not known. */
export function chatValues(event) {
  const sid = text(event.session_id);
  const own = { base: process.env.TEACH_IDE_LINK_BASE || '', exercise: process.env.TEACH_IDE_EXERCISE_DIR || '' };
  const saved = readSaved(sid);
  if (!inDaemon(sid)) {
    if (saved && keepsSaved(saved)) return saved;
    // A job folder of another session: the variables came through some other chat, so keep them out of the files.
    if (!process.env.CLAUDE_JOB_DIR) save(sid, own);
    return own;
  }
  if (saved) return saved;
  const before = runByDaemon(sid) ? ancestors(sid, text(event.transcript_path)) : [jobSession()]; // the second: after /clear
  for (const id of before) {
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
