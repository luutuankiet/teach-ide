/**
 * Saves focus sessions in `map/focus.json`, which gh-md-editor writes too.
 * Every change to a saved session carries the session as the caller last read it. When somebody
 * else changed it since, the change is refused and nothing is written.
 */
import { randomBytes } from 'node:crypto';
import { focusProblem, sessionProblem } from '../../../plugin/skills/teach-ide/scripts/map-files.mjs';
import { MapWriteError, changeMapFile } from './map-lock.ts';

export type FocusConcept = { node: string | null; title: string; why: string; items: string[] };
export type FocusSession = {
  id: string; title: string; source: { kind: 'node' | 'roadmap' | 'set' | 'custom'; id: string | null }; items: string[];
  createdAt: string; updatedAt: string; endedAt: string | null;
  /** `notesAt` is when the notes changed. A change to the notes does not move `updatedAt`. */
  notes: string; notesAt: string | null;
  purpose?: string | null; concepts?: FocusConcept[] | null; by?: { kind: 'agent'; name: string } | null; query?: string | null; partOf?: string | null;
};
export type FocusFile = { version: 1; sessions: Record<string, FocusSession>; active: string | null };
/** The session as last read. Passing the whole session works. */
export type Expect = Pick<FocusSession, 'id' | 'updatedAt' | 'notesAt'>;
export type NewSession = Pick<FocusSession, 'items'> & Partial<Pick<FocusSession, 'title' | 'source' | 'purpose' | 'concepts'>>;

const MAX_SESSIONS = 5000;
const MAX_TITLE = 300;

const emptyFocus = (): FocusFile => ({ version: 1, sessions: {}, active: null });
const refuse = (message: string) => new MapWriteError('refused', `${message}. Nothing was saved.`);
const stale = (message: string) => new MapWriteError('stale', `${message} Nothing was saved.`);
const unique = (items: string[]) => [...new Set(items)];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Always later than the time it replaces: two changes in one millisecond must not look like one.
const after = (last: string | null) => new Date(Math.max(Date.now(), last === null ? 0 : Date.parse(last) + 1)).toISOString();

function checked(session: FocusSession): FocusSession {
  const problem = sessionProblem(session.id, session);
  if (problem) throw refuse(`This focus session is not valid: ${problem}`);
  return session;
}

// The sessions stay as they are in the file, also those this version cannot read.
const saveFocus = (change: (now: FocusFile) => FocusFile) => changeMapFile<FocusFile>('focus.json', emptyFocus(), focusProblem, change);

function current(now: FocusFile, expect: Expect, withNotes: boolean): FocusSession {
  if (!Object.hasOwn(now.sessions, expect.id)) throw stale('This focus session was deleted somewhere else.');
  const session = now.sessions[expect.id];
  if (sessionProblem(expect.id, session)) throw refuse('This version of teach-ide cannot read this focus session, so it cannot change it');
  if (session.updatedAt !== expect.updatedAt) throw stale('This focus session was changed somewhere else since you opened it. Look at it again, then repeat your change.');
  if (withNotes && session.notesAt !== expect.notesAt) throw stale('The notes of this focus session were changed somewhere else since you opened it. Look at them again, then repeat your change.');
  return session;
}

type Fields = Partial<Pick<FocusSession, 'title' | 'items' | 'endedAt'>>;

async function changeSession(expect: Expect, fieldsOf: (session: FocusSession) => Fields, activeOf = (now: FocusFile) => now.active): Promise<FocusSession> {
  const saved = await saveFocus((now) => {
    const session = current(now, expect, false);
    const next = { ...session, ...fieldsOf(session) };
    if (!same(next, session)) next.updatedAt = after(session.updatedAt);
    return { ...now, sessions: { ...now.sessions, [session.id]: checked(next) }, active: activeOf(now) };
  });
  return saved.sessions[expect.id];
}

/** Makes a planned session. The active session stays active unless `active` is true. */
export async function createSession({ title = '', items, source = { kind: 'custom', id: null }, purpose, concepts }: NewSession, { active = false } = {}): Promise<FocusSession> {
  const id = randomBytes(12).toString('hex');
  const at = after(null);
  const session = checked({
    id, title: title.trim().slice(0, MAX_TITLE) || 'Focus session', source, items: unique(items),
    ...(purpose ? { purpose } : {}), ...(concepts?.length ? { concepts } : {}),
    createdAt: at, updatedAt: at, endedAt: null, notes: '', notesAt: null,
  });
  await saveFocus((now) => {
    if (Object.keys(now.sessions).length >= MAX_SESSIONS) throw refuse(`At most ${MAX_SESSIONS} focus sessions are kept`);
    return { ...now, sessions: { ...now.sessions, [id]: session }, active: active ? id : now.active };
  });
  return session;
}

export const renameSession = (expect: Expect, title: string) => changeSession(expect, () => ({ title: title.trim() }));

/** The whole list in its new order. */
export const setItems = (expect: Expect, items: string[]) => changeSession(expect, () => ({ items: unique(items) }));
export const addItems = (expect: Expect, items: string[]) => changeSession(expect, (s) => ({ items: unique([...s.items, ...items]) }));
export const removeItems = (expect: Expect, items: string[]) => changeSession(expect, (s) => ({ items: s.items.filter((id) => !items.includes(id)) }));

export async function setNotes(expect: Expect, notes: string): Promise<FocusSession> {
  const saved = await saveFocus((now) => {
    const session = current(now, expect, true);
    if (session.notes === notes) return now;
    return { ...now, sessions: { ...now.sessions, [session.id]: checked({ ...session, notes, notesAt: after(session.notesAt) }) } };
  });
  return saved.sessions[expect.id];
}

export async function makeActive(expect: Expect): Promise<void> {
  await saveFocus((now) => {
    if (current(now, expect, false).endedAt !== null) throw refuse('This focus session is finished. Reopen it first');
    return { ...now, active: expect.id };
  });
}

/** Puts this session aside. Nothing happens when another one is active by now. */
export async function leaveSession(expect: Expect): Promise<void> {
  await saveFocus((now) => (current(now, expect, false).id === now.active ? { ...now, active: null } : now));
}

export const finishSession = (expect: Expect) =>
  changeSession(expect, (s) => ({ endedAt: s.endedAt ?? after(null) }), (now) => (now.active === expect.id ? null : now.active));

/** Unfinished again, and active unless `active` is false. */
export const reopenSession = (expect: Expect, { active = true } = {}) =>
  changeSession(expect, () => ({ endedAt: null }), (now) => (active ? expect.id : now.active));

/** Deletes the session with its notes. The exercises and their results stay. */
export async function deleteSession(expect: Expect): Promise<void> {
  await saveFocus((now) => {
    const { [current(now, expect, true).id]: _gone, ...sessions } = now.sessions;
    return { ...now, sessions, active: now.active === expect.id ? null : now.active };
  });
}
