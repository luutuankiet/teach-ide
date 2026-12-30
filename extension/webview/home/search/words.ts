// The words that the search results show.
import type { HitKind } from '../../../src/home/messages';

export const KINDS: Record<HitKind, string> = { exercise: 'Exercise', roadmap: 'Roadmap', milestone: 'Milestone', topic: 'Topic', skill: 'Skill' };
export const STATES: Record<string, string> = {
  made: 'new', trying: 'trying', passed: 'passed', marked: 'marked done',
  new: 'new', learning: 'learning', claimed: 'marked done', done: 'done', skip: 'skipped',
};

/** The text cut into found words and the rest. Only whole words count, with any signs between the words of a longer name. */
export function parts(text: string, marks: string[]): { text: string; isMark: boolean }[] {
  const names = [...marks].sort((a, b) => b.length - a.length).map((mark) => mark.split(' ').join('[^\\p{L}\\p{N}]+'));
  if (!names.length) return [{ text, isMark: false }];
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])((?:${names.join('|')})s?)(?![\\p{L}\\p{N}])`, 'giu');
  return text.split(pattern).map((part, n) => ({ text: part, isMark: n % 2 === 1 })).filter((part) => part.text);
}
