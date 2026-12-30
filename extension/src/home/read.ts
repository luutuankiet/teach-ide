// Reads the home's answer from the small files. No editor code.
import { createHash } from 'node:crypto';
// @ts-ignore: plain JS shared with the plugin
import { homeData } from '../../../plugin/skills/teach-ide/scripts/home-data.mjs';
import { stampOf, tracked, type Sources } from './sources.ts';

export type HomeData = ReturnType<typeof homeData>;
/** One full read. `body` is the answer as JSON, `digest` its fingerprint. */
export type Reading = { body: string; digest: string; sources: Sources };

export const digestOf = (body: string) => createHash('sha256').update(body).digest('hex');

/** `readerFile` is the program that reads: after an update the answer is read again. */
export function readHome(projects: string[], starterFile: string | undefined, readerFile: string): Reading {
  const { value: data, sources } = tracked(() => homeData(projects, { starterFile }));
  sources.set(readerFile, stampOf(readerFile));
  const body = JSON.stringify(data);
  return { body, digest: digestOf(body), sources };
}
