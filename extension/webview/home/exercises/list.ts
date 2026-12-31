// What the exercise list shows: filters, topics, counts, and the weeks of the activity picture. No page code here.
import type { HomeData, HomeExercise } from '../../../src/home/data';
import type { PageView } from '../../../src/home/messages';

export type CoreState = HomeExercise['coreState'];
export const STATE_NAMES: Record<CoreState, string> = { made: 'Not started', trying: 'Trying', passed: 'Passed', marked: 'Marked by you' };
const LEVEL_ORDER = ['intro', 'core', 'stretch'];

/** `todo` leaves out what is passed or marked. */
export type StateFilter = 'all' | 'todo' | CoreState;
export type ListView = { text: string; state: StateFilter; level: string; groups: Record<string, boolean>; days: boolean; scroll: number };
export type Topic = { path: string; title: string; place: string; rows: HomeExercise[]; total: number; passed: number; marked: number };

const isFolds = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** Each field alone: the view may come from another version. `folded` is how 0.4.1 and older saved the closed topics. */
export function readListView({ text, state, level, groups, folded, days, scroll }: PageView): ListView {
  return {
    text: typeof text === 'string' ? text : '',
    state: ['all', 'todo', ...Object.keys(STATE_NAMES)].includes(state as string) ? state as StateFilter : 'all',
    level: typeof level === 'string' ? level : '',
    groups: isFolds(groups) ? Object.fromEntries(Object.entries(groups).filter((one): one is [string, boolean] => typeof one[1] === 'boolean'))
      : Array.isArray(folded) ? Object.fromEntries(folded.filter((path) => typeof path === 'string').map((path) => [path, false])) : {},
    days: days === true,
    scroll: typeof scroll === 'number' && scroll > 0 ? scroll : 0,
  };
}

const LONG = 30;
/** Is this topic open? What the learner chose holds. Else a long list starts closed, so that its topics can be seen at once. */
export const isOpen = (groups: ListView['groups'], topics: Topic[], path: string): boolean =>
  (Object.hasOwn(groups, path) ? groups[path] : topics.length < 2 || topics.reduce((sum, { total }) => sum + total, 0) <= LONG);

export function countStates(exercises: HomeExercise[]): Record<CoreState, number> {
  const counts = { made: 0, trying: 0, passed: 0, marked: 0 };
  for (const { coreState } of exercises) counts[coreState]++;
  return counts;
}

/** Known levels in their order, then any other. */
export function levelsOf(exercises: HomeExercise[]): string[] {
  const rank = (level: string) => (LEVEL_ORDER.indexOf(level) + 1) || LEVEL_ORDER.length + 1;
  return [...new Set(exercises.flatMap(({ level }) => level ?? []))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

const titleOf = (topic: string) => { const words = topic.replace(/[-_]+/g, ' ').trim() || topic; return words[0].toUpperCase() + words.slice(1); };
const byName = new Intl.Collator(undefined, { numeric: true });

/** One topic per folder: two projects can each have a topic of the same name, and then `place` tells them apart. */
export function topicsOf({ exercises, topicMeta }: Pick<HomeData, 'exercises' | 'topicMeta'>): Topic[] {
  const topics = new Map<string, Topic>();
  for (const e of exercises) {
    let topic = topics.get(e.topicPath);
    if (!topic) topics.set(e.topicPath, topic = { path: e.topicPath, title: topicMeta?.[e.topicPath]?.title || titleOf(e.topic), place: '', rows: [], total: 0, passed: 0, marked: 0 });
    topic.rows.push(e);
    topic.total++;
    if (e.coreState === 'passed') topic.passed++;
    if (e.coreState === 'marked') topic.marked++;
  }
  const all = [...topics.values()].sort((a, b) => byName.compare(a.title, b.title) || byName.compare(a.path, b.path));
  for (const [n, topic] of all.entries()) {
    topic.rows.sort((a, b) => byName.compare(a.name, b.name));
    if (all[n - 1]?.title === topic.title || all[n + 1]?.title === topic.title) topic.place = topic.path;
  }
  return all;
}

/** The topics with only the rows that match. Every word must be in the title or the topic. Counts stay those of the whole topic. */
export function filterTopics(topics: Topic[], { text, state, level }: Pick<ListView, 'text' | 'state' | 'level'>): Topic[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const isWanted = (topic: Topic, e: HomeExercise) => {
    if (level && e.level !== level) return false;
    if (state === 'todo' ? e.coreState === 'passed' || e.coreState === 'marked' : state !== 'all' && e.coreState !== state) return false;
    const where = `${e.title} ${topic.title}`.toLowerCase();
    return words.every((word) => where.includes(word));
  };
  return topics.map((topic) => ({ ...topic, rows: topic.rows.filter((e) => isWanted(topic, e)) })).filter(({ rows }) => rows.length);
}

// ---------- activity ----------

export type Day = HomeData['activity'][number];
export const dayName = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The last `count` weeks, oldest first, each from Monday; the last one ends today. Days without a try have 0. */
export function weeksOf(activity: Day[], count: number, today = new Date()): Day[][] {
  const known = new Map(activity.map((day) => [day.d, day]));
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7) - (count - 1) * 7);
  const weeks: Day[][] = [];
  for (let n = 0; ; n++) {
    const d = dayName(new Date(start.getFullYear(), start.getMonth(), start.getDate() + n));
    if (d > dayName(today)) return weeks;
    if (n % 7 === 0) weeks.push([]);
    weeks.at(-1)!.push(known.get(d) ?? { d, tries: 0, passes: 0 });
  }
}
