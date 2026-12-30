// Picking exercises on the map to make a focus session from. Pure functions: the page keeps the picks,
// the map says what a click would change. The rules are those of gh-md-editor's `src/lib/pick.svelte.ts`.
import type { LearningGraph } from '../../../src/lib/web/src/lib/learning-graph';
import { exercisesIn } from '../../../src/lib/web/src/lib/select-index';

/** `picked`: exercise ids. `finished`: done, skipped or archived ones, which picking a whole branch leaves out. */
export type PickState = { picked: ReadonlySet<string>; finished: ReadonlySet<string> };
/** `left`: finished ones the reader asked for with a branch, not picked. `said`: why nothing happened. */
export type PickChange = { add: string[]; remove: string[]; left: string[]; said?: string };
export type PickEntry = { label: string; title: string; out: boolean; off: string | null };

const change = (part: Partial<PickChange>): PickChange => ({ add: [], remove: [], left: [], ...part });

// Every branch on screen asks again after each pick, and a graph never changes once built.
const known = new WeakMap<LearningGraph, Map<string, string[]>>();
/** Every exercise under an item, archived ones too. Do not change the array. */
export function leavesUnder(graph: LearningGraph, id: string): string[] {
  let leaves = known.get(graph);
  if (!leaves) known.set(graph, leaves = new Map());
  let ids = leaves.get(id);
  if (!ids) {
    const node = graph.node(id);
    leaves.set(id, ids = node ? exercisesIn(graph, node, true).map((n) => n.id) : []);
  }
  return ids;
}

/** 'all' does not count finished ones, unless there is nothing else in the branch. */
export function pickedOf({ picked, finished }: PickState, leaves: readonly string[]): 'all' | 'some' | 'none' {
  if (!leaves.some((id) => picked.has(id))) return 'none';
  const todo = leaves.filter((id) => !finished.has(id));
  return (todo.length ? todo : leaves).every((id) => picked.has(id)) ? 'all' : 'some';
}

function addUnder({ picked, finished }: PickState, leaves: readonly string[], title: string, hidden = 0): PickChange {
  if (!leaves.length) return change({ said: hidden ? `Filter on: ${hidden === 1 ? '1 exercise here is' : `${hidden} exercises here are`} hidden.` : `No exercises in "${title}".` });
  const fresh = leaves.filter((id) => !picked.has(id));
  return change({ add: fresh.filter((id) => !finished.has(id)), left: fresh.filter((id) => finished.has(id)) });
}

/** `leaves`: what a branch holds, null for an exercise. `hidden`: how many more the filter hides. */
export function togglePick(state: PickState, id: string, title: string, leaves: readonly string[] | null, hidden = 0): PickChange {
  if (!leaves) return state.picked.has(id) ? change({ remove: [id] }) : change({ add: [id] });
  if (leaves.length && pickedOf(state, leaves) === 'all') return change({ remove: leaves.filter((one) => state.picked.has(one)) });
  return addUnder(state, leaves, title, hidden);
}

/** Only adds. `between`: the exercises from the last pick to this one, null when they are not neighbours. */
export function extendPick(state: PickState, id: string, title: string, leaves: readonly string[] | null, between: readonly string[] | null, hidden = 0): PickChange {
  if (leaves) return addUnder(state, leaves, title, hidden);
  return between ? addUnder(state, between, title) : change({ add: state.picked.has(id) ? [] : [id] });
}

/** "2 of 5 picked", null for a branch without exercises. */
export function pickedLine({ picked, finished }: PickState, leaves: readonly string[]): string | null {
  if (!leaves.length) return null;
  const counted = leaves.filter((id) => !finished.has(id) || picked.has(id));
  return `${counted.filter((id) => picked.has(id)).length} of ${counted.length} picked`;
}

/** The words of a button that does what `togglePick` does. */
export function pickEntry(state: PickState, id: string, title: string, leaves: readonly string[] | null, hidden = 0): PickEntry {
  const entry = (label: string, tip: string, out = false, off: string | null = null): PickEntry => ({ label, title: `${tip} (x)`, out, off });
  if (!leaves) return state.picked.has(id) ? entry('Take out of picked', 'Takes it out of the picks', true) : entry('Pick', 'Picks it for a focus session');
  if (!leaves.length) return entry('Pick', '', false, hidden ? 'Hidden by the filter' : `No exercises in "${title}"`);
  const { add, remove } = togglePick(state, id, title, leaves);
  if (remove.length) return entry(`Take out of picked (${remove.length})`, 'Takes everything in here out of the picks', true);
  return entry(`Pick (${add.length})`, add.length ? 'Picks what is left to do in here' : 'Everything in here is done, skipped or archived');
}

export const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const PICK_KEY = MAC ? 'Cmd' : 'Ctrl';
// On macOS Ctrl click is a right click, and stays one.
export const isToggle = (e: { ctrlKey: boolean; metaKey: boolean }) => (MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey || e.metaKey);
