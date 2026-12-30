// What the map shows on top of the graph: the active focus session, where the reader is, and moves not in the file yet.
import type { HomeData, HomeExercise } from '../../../src/home/data';
import { exerciseNodeId, type LearningGraph } from '../../../src/lib/web/src/lib/learning-graph';
import type { SessionMarks } from '../../../src/lib/web/src/lib/map-session';
import type { Pin } from '../../../src/lib/web/src/lib/map-types';

export type Moves = Record<string, Pin | null>;
const same = (a: Pin | null | undefined, b: Pin | null | undefined) => (!a || !b ? !a === !b : a.parent === b.parent && a.dx === b.dx && a.dy === b.dy);

/** Only the items that moved: two quick drags then never undo each other. */
export function movesBetween(before: Record<string, Pin>, after: Record<string, Pin>): Moves {
  const ids = new Set([...Object.keys(before), ...Object.keys(after)]);
  return Object.fromEntries([...ids].filter((id) => !same(before[id], after[id])).map((id) => [id, after[id] ?? null]));
}
export function withMoves(saved: Record<string, Pin>, moves: Moves): Record<string, Pin> {
  return Object.fromEntries(Object.entries({ ...saved, ...moves }).filter((entry): entry is [string, Pin] => entry[1] !== null));
}
/** The moves that are not in the file yet. */
export const unsaved = (saved: Record<string, Pin>, moves: Moves): Moves => Object.fromEntries(Object.entries(moves).filter(([id, pin]) => !same(saved[id], pin)));
/** Without a refused save, but with any later move of the same item. */
export const withoutRefused = (moves: Moves, refused: Moves): Moves => Object.fromEntries(Object.entries(moves).filter(([id, pin]) => !(id in refused) || !same(refused[id], pin)));

/** Items of a session are map ids, `ex:<folder>/<name>`: no writer accepts another form. */
export function sessionMarks(graph: LearningGraph, focus: HomeData['focus']): SessionMarks | null {
  const items = focus.active ? focus.sessions[focus.active]?.items : null;
  if (!Array.isArray(items)) return null;
  const marks: SessionMarks = { flags: new Map(), next: null, inside: new Map() };
  for (const item of items) {
    const id = graph.resolve(item);
    if (!id || marks.flags.has(id) || graph.node(id)?.kind !== 'exercise') continue;
    const isCleared = graph.node(id)!.state === 'done';
    marks.flags.set(id, isCleared ? 'cleared' : 'left');
    if (!isCleared) marks.next ??= id;
    for (const up of graph.upward(id).slice(1)) {
      const part = marks.inside.get(up) ?? { total: 0, cleared: 0 };
      marks.inside.set(up, { total: part.total + 1, cleared: part.cleared + Number(isCleared) });
    }
  }
  return marks.flags.size ? marks : null;
}

export const idOf = (exercise: HomeExercise) => exerciseNodeId(exercise.topic, exercise.name);
/** The exercise with the latest try. */
export function hereOf(graph: LearningGraph, exercises: HomeExercise[]): string | null {
  const latest = exercises.filter((e) => e.last).sort((a, b) => b.last!.localeCompare(a.last!))[0];
  return latest ? graph.resolve(idOf(latest)) : null;
}
