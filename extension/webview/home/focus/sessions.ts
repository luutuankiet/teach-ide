// What the Focus page shows of the sessions: items, progress, the next one, the order. No page code here.
import type { HomeData, HomeExercise } from '../../../src/home/data';
import type { Expect, FocusSession } from '../../../src/home/focus-writer';
import { exerciseNodeId } from '../../../src/lib/web/src/lib/learning-graph';

export type { Expect, FocusSession };
/** `exercise` is null when it is not on this computer. */
export type SessionItem = { id: string; exercise: HomeExercise | null };
export type Draft = { base: FocusSession; text: string; problem: string };

export const itemIdOf = ({ topic, name }: HomeExercise) => exerciseNodeId(topic, name);
export const expectOf = ({ id, updatedAt, notesAt }: FocusSession): Expect => ({ id, updatedAt, notesAt });

/** Two projects can have an exercise with the same id: the first one counts. */
export function exercisesById(data: HomeData): Map<string, HomeExercise> {
  const all = new Map<string, HomeExercise>();
  for (const e of data.exercises) if (!all.has(itemIdOf(e))) all.set(itemIdOf(e), e);
  return all;
}

const newest = (a: FocusSession, b: FocusSession) => b.updatedAt.localeCompare(a.updatedAt);
export function sessionsOf(data: HomeData) {
  const all = (Object.values(data.focus.sessions) as FocusSession[]).sort(newest);
  const active = all.find(({ id, endedAt }) => id === data.focus.active && endedAt === null) ?? null;
  return { active, open: all.filter((s) => s.endedAt === null && s !== active), finished: all.filter((s) => s.endedAt !== null) };
}

export const itemsOf = (session: FocusSession, exercises: Map<string, HomeExercise>): SessionItem[] =>
  session.items.map((id) => ({ id, exercise: exercises.get(id) ?? null }));
/** Only a real pass counts, not a mark by hand. */
export const passedOf = (items: SessionItem[]) => items.filter(({ exercise }) => exercise?.coreState === 'passed').length;
/** The first item left to do that can be opened here. One marked done by hand is not left. */
export const nextOf = (items: SessionItem[]) => items.find(({ exercise }) => exercise && exercise.coreState !== 'passed' && exercise.coreState !== 'marked') ?? null;

export function moved(items: string[], id: string, by: number): string[] {
  const from = items.indexOf(id), to = from + by;
  if (from < 0 || to < 0 || to >= items.length) return items;
  const next = items.toSpliced(from, 1);
  next.splice(to, 0, id);
  return next;
}

/** What is in the file and not on the page, in words; empty when nothing is left out. */
export function leftOut(data: HomeData): string {
  const mine = data.problems.filter(({ file }) => /[\\/]focus\.json$/.test(file));
  const bad = mine.filter(({ code }) => code === 'bad-session').length;
  if (bad) return `${bad === 1 ? '1 session' : `${bad} sessions`} cannot be read and ${bad === 1 ? 'is' : 'are'} not shown here. The file keeps ${bad === 1 ? 'it' : 'them'} as ${bad === 1 ? 'it is' : 'they are'}.`;
  return mine.length ? 'The file with your focus sessions cannot be read, so none are shown here and nothing can be saved.' : '';
}

/**
 * The session to compare the next change with, after one of our own saves. It moves on only from the
 * session that was sent. Else a change from outside in between would be written over without a word.
 */
export function moveOn(base: FocusSession, sent: FocusSession, saved: FocusSession, withNotes: boolean): FocusSession {
  if (base.id !== sent.id || base.updatedAt !== sent.updatedAt) return base;
  const isMine = withNotes && base.notesAt === sent.notesAt;
  return { ...saved, notes: isMine ? saved.notes : base.notes, notesAt: isMine ? saved.notesAt : base.notesAt };
}

const isDraft = (value: any): value is Draft => !!value && typeof value.text === 'string' && typeof value.problem === 'string'
  && typeof value.base?.id === 'string' && typeof value.base.updatedAt === 'string' && Array.isArray(value.base.items);
/** Each draft alone: the view may come from another version. */
export const readDrafts = (value: unknown): Record<string, Draft> =>
  Object.fromEntries(Object.entries(typeof value === 'object' && value ? value : {}).filter(([, draft]) => isDraft(draft)));
