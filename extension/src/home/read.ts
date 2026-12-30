// Reads the home's answer from the small files, and the text that keyword search looks in. No editor code.
import { createHash } from 'node:crypto';
// @ts-ignore: plain JS shared with the plugin
import { homeData } from '../../../plugin/skills/teach-ide/scripts/home-data.mjs';
import { stampOf, tracked, type Sources } from './sources.ts';

export type HomeData = ReturnType<typeof homeData>;
/** `id` is the folder of an exercise, or the node's own id. */
export type Item = { kind: 'exercise' | 'roadmap' | 'milestone' | 'topic' | 'skill'; id: string; title: string; aliases: string; body: string };
/** One full read. `body` is the answer as JSON, `digest` its fingerprint. */
export type Reading = { body: string; digest: string; items: Item[]; sources: Sources };

export const digestOf = (body: string) => createHash('sha256').update(body).digest('hex');
const words = (...values: unknown[]) => values.flat().filter((v) => typeof v === 'string' && v).join('\n');

type Node = { id: string; title?: string; kind?: string; parent?: string; aliases?: string[]; blurb?: string; about?: string };
type Exercise = { dir: string; topic: string; name: string; title: string; topicPath: string; summary: string | null; lesson: Record<string, unknown> };

function itemsOf(data: HomeData): Item[] {
  const exercises = (data.exercises as Exercise[]).map((e): Item => ({
    kind: 'exercise', id: e.dir, title: e.title, aliases: words(e.name, e.lesson.tags),
    body: words(e.topic, data.topicMeta[e.topicPath]?.title, e.summary, e.lesson.pattern, e.lesson.task),
  }));
  const node = (n: Node, kind: Item['kind']): Item => ({ kind, id: n.id, title: words(n.title) || n.id, aliases: words(n.aliases), body: words(n.blurb, n.about) });
  const roadmaps = (data.roadmaps as (Node & { nodes: Node[] })[])
    .flatMap((r) => [node(r, 'roadmap'), ...r.nodes.map((n) => node(n, n.parent ? 'topic' : 'milestone'))]);
  const skills = ((data.skillMap?.nodes ?? []) as Node[]).map((n) => node(n, 'skill'));
  return [...exercises, ...roadmaps, ...skills];
}

/** `readerFile` is the program that reads: after an update the answer is read again. */
export function readHome(projects: string[], starterFile: string | undefined, readerFile: string): Reading {
  const { value: data, sources } = tracked(() => homeData(projects, { starterFile }));
  sources.set(readerFile, stampOf(readerFile));
  const body = JSON.stringify(data);
  return { body, digest: digestOf(body), items: itemsOf(data), sources };
}
