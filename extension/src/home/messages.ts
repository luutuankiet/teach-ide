// What the exercise home and the extension send each other, and the checks on what the page sends. No editor code here.
import type { Pin } from '../lib/web/src/lib/map-types';
import type { HomeData } from './data';
import type { Expect, FocusSession } from './focus-writer';

export const PAGE_IDS = ['exercises', 'map', 'roadmaps', 'skills', 'focus'] as const;
export type PageId = (typeof PAGE_IDS)[number];

/** What a page keeps of the reader's choices: filters, open branches. Plain JSON, its own business. */
export type PageView = Record<string, unknown>;
export type HomeView = { page: PageId; pages: Partial<Record<PageId, PageView>> };

export const EXERCISE_ACTIONS = ['open', 'check', 'chat', 'reveal'] as const;
export type ExerciseAction = (typeof EXERCISE_ACTIONS)[number];
/** Changes to the learner's own files, one kind in each message. `mark`: done by hand, or that undone. `pins`: only the items that changed, null puts one back. */
export type Save = { pins: Record<string, Pin | null> } | { mark: { dir: string; done: boolean } } | { focus: FocusChange };
/** `ask` is the number of the change: the answer `saved` has the same one. `expect` is the session as the page last read it. */
export type FocusChange = { ask: number } & (
  | { do: 'create'; title: string; items: string[]; active: boolean }
  | { do: 'rename'; expect: Expect; title: string }
  | { do: 'notes'; expect: Expect; notes: string }
  /** `order` has the whole list in its new order. */
  | { do: 'add' | 'remove' | 'order'; expect: Expect; items: string[] }
  | { do: 'activate' | 'leave' | 'finish' | 'reopen' | 'delete'; expect: Expect });
export const MAX_TITLE = 300;
export const MAX_NOTES = 20_000;
export const MAX_ITEMS = 5000;

export type HitKind = 'exercise' | 'roadmap' | 'milestone' | 'topic' | 'skill';
/** `id` is the folder of an exercise, or the item's own id. `marks` are the words to show as found. */
export type Hit = { kind: HitKind; id: string; title: string; place: string; state: string | null; line: string; marks: string[]; /** `set/01-name` of an exercise. */ folder: string | null };
/** `isExact`: a hit holds every word that was typed, not only a similar spelling. `isNamed`: the first hits have the name that was typed.
 * `noSuchName`: a folder name was typed and no exercise has it. */
export type Found = { hits: Hit[]; total: number; isExact: boolean; isNamed: boolean; noSuchName: string | null };
/** In the view of the page that a search result opens, under the key `target`. An exercise opens by itself and has none. */
export type Target = { kind: Exclude<HitKind, 'exercise'>; id: string };
export const MAX_QUERY = 300;

export type ToHome =
  /** The answer to a focus change, after the new data. `session` is the changed one as it was saved; null when it failed, or when the change was not to the session itself. */
  | { type: 'saved'; ask: number; session: FocusSession | null; problem: string | null }
  /** `id` is the number of the question. `found` is null when the search failed. */
  | { type: 'found'; id: number; found: Found | null }
  | { type: 'view'; view: HomeView }
  | { type: 'data'; data: HomeData }
  | { type: 'busy'; busy: boolean }
  /** Chosen in the menu of the side bar, for one exercise. */
  | { type: 'item'; action: 'showOnMap' | 'pick'; dir: string }
  /** The pins of a save that was refused, and why. */
  | { type: 'pinsRefused'; pins: Record<string, Pin | null>; message: string }
  | { type: 'failed'; message: string };
export type FromHome =
  | { type: 'ready' }
  | { type: 'refresh' }
  | { type: 'firstExercise' }
  | { type: 'view'; view: HomeView }
  | { type: 'exercise'; action: ExerciseAction; dir: string }
  | { type: 'save'; save: Save }
  | { type: 'search'; id: number; query: string };

const MAX_VIEW = 200_000;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const hasKeys = (value: Record<string, unknown>, ...keys: string[]) => Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
const isPage = (value: unknown): value is PageId => PAGE_IDS.includes(value as PageId);
const isPin = (value: unknown) => isObject(value) && hasKeys(value, 'parent', 'dx', 'dy')
  && typeof value.parent === 'string' && Number.isFinite(value.dx) && Number.isFinite(value.dy);

const isText = (value: unknown, max: number, min = 0): value is string => typeof value === 'string' && value.length >= min && value.length <= max;
const isExpect = (value: unknown) => isObject(value) && hasKeys(value, 'id', 'updatedAt', 'notesAt')
  && isText(value.id, 80, 1) && isText(value.updatedAt, 40, 1) && (value.notesAt === null || isText(value.notesAt, 40, 1));
const isItems = (value: unknown) => Array.isArray(value) && value.length <= MAX_ITEMS && value.every((id) => isText(id, 500, 4) && id.startsWith('ex:'));

function isFocusChange(value: unknown): value is FocusChange {
  if (!isObject(value) || !Number.isSafeInteger(value.ask)) return false;
  if (value.do === 'create') return hasKeys(value, 'ask', 'do', 'title', 'items', 'active') && isText(value.title, MAX_TITLE) && isItems(value.items) && typeof value.active === 'boolean';
  if (!isExpect(value.expect)) return false;
  switch (value.do) {
    case 'rename': return hasKeys(value, 'ask', 'do', 'expect', 'title') && isText(value.title, MAX_TITLE) && !!value.title.trim();
    case 'notes': return hasKeys(value, 'ask', 'do', 'expect', 'notes') && isText(value.notes, MAX_NOTES);
    case 'add': case 'remove': case 'order': return hasKeys(value, 'ask', 'do', 'expect', 'items') && isItems(value.items);
    case 'activate': case 'leave': case 'finish': case 'reopen': case 'delete': return hasKeys(value, 'ask', 'do', 'expect');
    default: return false;
  }
}

const isSave = (value: unknown): value is Save => isObject(value) && (
  (hasKeys(value, 'focus') && isFocusChange(value.focus))
  || (hasKeys(value, 'pins') && isObject(value.pins) && Object.values(value.pins).every((pin) => pin === null || isPin(pin)))
  || (hasKeys(value, 'mark') && isObject(value.mark) && hasKeys(value.mark, 'dir', 'done') && typeof value.mark.dir === 'string' && !!value.mark.dir && typeof value.mark.done === 'boolean'));

/** The view if it is one, else null. Also for one that was saved, maybe by another version. */
export function readView(value: unknown): HomeView | null {
  if (!isObject(value) || !hasKeys(value, 'page', 'pages') || !isPage(value.page) || !isObject(value.pages)) return null;
  if (!Object.entries(value.pages).every(([id, view]) => isPage(id) && isObject(view))) return null;
  return JSON.stringify(value).length <= MAX_VIEW ? value as HomeView : null;
}

/** The message if it is one the page may send, else null. */
export function readMessage(value: unknown): FromHome | null {
  if (!isObject(value)) return null;
  switch (value.type) {
    case 'ready': case 'refresh': case 'firstExercise':
      return hasKeys(value, 'type') ? { type: value.type } : null;
    case 'view': {
      const view = readView(value.view);
      return view && hasKeys(value, 'type', 'view') ? { type: 'view', view } : null;
    }
    case 'exercise':
      return hasKeys(value, 'type', 'action', 'dir') && EXERCISE_ACTIONS.includes(value.action as ExerciseAction) && typeof value.dir === 'string' && value.dir
        ? value as FromHome : null;
    case 'save':
      return hasKeys(value, 'type', 'save') && isSave(value.save) ? { type: 'save', save: value.save } : null;
    case 'search':
      return hasKeys(value, 'type', 'id', 'query') && Number.isSafeInteger(value.id) && typeof value.query === 'string' && value.query.length <= MAX_QUERY
        ? value as FromHome : null;
    default: return null;
  }
}
