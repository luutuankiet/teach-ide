// Keyword search over the answer that the home shows. The order is the web's own: its ranking file
// is copied unchanged. The documents and links are built as in the web's learner-search.mjs. No editor code.
//
// Every document is ranked. The full-text table cannot narrow them first: a score depends on how many
// documents hold a word, and a typing slip, a start of a word or another name for it may not be found there.
import type { HomeData } from './data.ts';
import { MAX_QUERY, type Found, type Hit, type HitKind } from './messages.ts';
// @ts-ignore: plain JS
import * as web from '../lib/web/server/learner-search-rank.mjs';
import type * as Web from './learner-search-rank.types.ts';

const { ALIAS_GROUPS, buildIndex, hasFullMatch, looksLikeName, nameMatchOf, rank, typedName, wordsOf } = web as unknown as typeof Web;
const LIMIT = 30;
const BEFORE = 40, LONGEST = 160; // characters of a text line

type Doc = Web.RankItem & { kind: HitKind; target: string; shown: string; place: string; state: string | null; refs: [string, unknown][]; links: { to: string; relation: string }[]; named: Web.NamedItem };
export type SearchIndex = Web.RankIndex<Doc>;
type Node = { id: string; title?: string; parent?: string; blurb?: string; about?: string; aliases?: string[]; prereqs?: string[] };
type NodeMap = { id: string; title?: string; blurb?: string; summary?: string; nodes: Node[] };

const list = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v) => typeof v === 'string') : []);

function exerciseDocs(data: HomeData): Doc[] {
  const taken = new Set<string>();
  return data.exercises.map((e) => {
    const lesson = (e.lesson ?? {}) as Record<string, any>;
    const topicTitle = data.topicMeta?.[e.topicPath]?.title;
    const name = `exercise:${e.topic}/${e.name}`;
    const id = taken.has(name) ? `${name}~${e.dir}` : name;
    taken.add(name);
    return {
      id, title: e.name, kind: 'exercise', target: e.dir, shown: e.title, place: topicTitle || e.topic, state: e.coreState,
      fields: { topic: e.topic, topicTitle, summary: e.summary, principle: lesson.principle, pattern: lesson.pattern, tags: list(lesson.tags) },
      refs: [['topic', lesson.nodes], ['skill', lesson.skills], ['buildsOn', lesson.buildsOn], ['prerequisite', lesson.prerequisites]], links: [],
      named: { kind: 'exercise', title: e.name, displayTitle: e.title, place: e.topic, displayPlace: topicTitle, open: { path: e.dir } },
    };
  });
}

function mapDocs(map: NodeMap, isSkills: boolean, stateOf: (id: string) => string | null): Doc[] {
  const titles = new Map(map.nodes.map((n) => [n.id, n.title ?? n.id]));
  const title = map.title ?? map.id;
  const whole: Doc = {
    id: `roadmap:${map.id}`, title, kind: isSkills ? 'skill' : 'roadmap', target: map.id, shown: title, place: '', state: null,
    fields: { blurb: map.blurb ?? map.summary }, refs: [], links: [], named: { kind: 'map', title },
  };
  return [whole, ...map.nodes.map((n): Doc => ({
    id: `node:${n.id}`, title: n.title ?? n.id, kind: isSkills ? 'skill' : n.parent ? 'topic' : 'milestone', target: n.id, shown: n.title ?? n.id,
    place: [title, n.parent && titles.get(n.parent)].filter(Boolean).join(' > '), state: stateOf(n.id),
    fields: { blurb: n.blurb, about: n.about, aliases: list(n.aliases), roadmap: title },
    refs: [['parent', n.parent ? [n.parent] : []], ['prerequisite', n.prereqs]], links: [], named: { kind: 'map', title: n.title ?? n.id },
  }))];
}

/** A lesson names things loosely: a full node id, a bare skill id, or an exercise. */
function addLinks(docs: Doc[], topicOf: (doc: Doc) => string) {
  const ids = new Set(docs.map((d) => d.id));
  const loose = new Map<string, string>();
  for (const doc of docs) {
    const names = doc.kind === 'exercise' ? [doc.title] : doc.kind === 'skill' ? list(doc.fields.aliases) : [];
    for (const name of names) if (!loose.has(name)) loose.set(name, doc.id);
  }
  for (const doc of docs) for (const [relation, refs] of doc.refs) for (const ref of list(refs)) {
    const to = [`node:${ref}`, `node:skills.${ref}`, `exercise:${ref}`, `exercise:${topicOf(doc)}/${ref}`].find((id) => ids.has(id)) ?? loose.get(ref);
    if (to) doc.links.push({ to, relation });
  }
}

export function indexOf(data: HomeData): SearchIndex {
  const progress = (data.progress ?? {}) as Record<string, string>;
  const docs = [
    ...exerciseDocs(data),
    ...(data.roadmaps as unknown as NodeMap[]).flatMap((r) => mapDocs(r, false, (id) => progress[id] ?? null)),
    ...(data.skillMap ? mapDocs(data.skillMap as unknown as NodeMap, true, (id) => data.skillCounts[id]?.state ?? null) : []),
  ];
  addLinks(docs, (doc) => (doc.kind === 'exercise' ? String(doc.fields.topic) : doc.place));
  return buildIndex(docs);
}

/** Every match, best first, exactly as the web orders them. */
export const rankAll = (index: SearchIndex, query: string) => rank(index, query.trim().slice(0, MAX_QUERY));

/** A line of the text that matched, from a little before the match. */
function lineOf(doc: Doc, reason: Web.RankReason, marks: string[]): string {
  if (reason.field === 'title') return typeof doc.fields.summary === 'string' ? cut(doc.fields.summary, 0) : '';
  const text = [doc.fields[reason.field] ?? ''].flat().join(', ').replace(/\s+/g, ' ').trim();
  const places = marks.map((mark) => text.toLowerCase().indexOf(mark)).filter((at) => at >= 0);
  return cut(text, places.length ? Math.min(...places) : 0);
}
function cut(text: string, at: number): string {
  const from = at <= BEFORE ? 0 : text.indexOf(' ', at - BEFORE) + 1;
  const start = from > at ? at : from;
  const end = text.length <= start + LONGEST ? text.length : Math.max(text.lastIndexOf(' ', start + LONGEST), at + 1);
  return `${start ? '...' : ''}${text.slice(start, end)}${end < text.length ? '...' : ''}`;
}

function hitOf({ item, matched, reason, via }: Web.Ranked<Doc>): Hit {
  const names = reason?.how === 'alias' ? ALIAS_GROUPS[reason.group!].map((name) => wordsOf(name).join(' ')) : [];
  const marks = [...matched, ...names];
  return {
    kind: item.kind, id: item.target, title: item.shown, place: item.place, state: item.state, marks,
    line: reason ? lineOf(item, reason, marks) : via ? `Linked to ${via.item.shown}` : '',
    folder: item.kind === 'exercise' ? `${item.named.place}/${item.title}` : null,
  };
}

export function search(index: SearchIndex, query: string): Found {
  const found = rankAll(index, query);
  const name = typedName(query.slice(0, MAX_QUERY));
  // What the words name comes first, also when the ranking did not find it, as for a pasted link.
  const named = new Set(index.items.filter((item) => nameMatchOf(item.named, name)));
  const ranked = found.filter((row) => named.has(row.item));
  const listed = new Set(ranked.map((row) => row.item));
  for (const item of named) if (!listed.has(item)) ranked.push({ item, score: 0, full: true, strong: true, words: [], matched: [], reason: null, via: null });
  ranked.push(...found.filter((row) => !named.has(row.item)));
  return {
    hits: ranked.slice(0, LIMIT).map(hitOf), total: ranked.length, isExact: named.size > 0 || hasFullMatch(ranked), isNamed: named.size > 0,
    noSuchName: !named.size && looksLikeName(name) ? name.split('/').slice(-2).join('/') : null,
  };
}
