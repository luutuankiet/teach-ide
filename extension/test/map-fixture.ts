// An invented learner's map with as many exercises as asked for.
import type { LearningGraphInput } from '../src/lib/web/src/lib/learning-graph';

const TOPICS = 10;
const STATES = ['done', 'attempted', 'new', 'new'] as const;

export function mapInput(count: number): LearningGraphInput {
  const exercises = Array.from({ length: count }, (_, n) => ({
    topic: `topic-${n % TOPICS}`, name: `exercise-${n}`, state: STATES[n % STATES.length], lesson: { nodes: [`skills.topic-${n % TOPICS}`] },
  }));
  const area = { source: 'builtin' as const, version: 1, updatedAt: '2026-01-01T00:00:00Z' };
  const nodes = [
    { id: 'skills.python', title: 'Python', kind: 'milestone' as const, order: 0 },
    { id: 'skills.data', title: 'Data', kind: 'milestone' as const, order: 1 },
    ...Array.from({ length: TOPICS }, (_, n) => ({ id: `skills.topic-${n}`, title: `Topic ${n}`, kind: 'topic' as const, parent: n % 2 ? 'skills.data' : 'skills.python', order: n })),
  ];
  return { exercises, roadmaps: [], skillMap: { id: 'skills', title: 'Code', summary: 'What to learn', ...area, nodes } };
}
export const TOPIC_IDS = Array.from({ length: TOPICS }, (_, n) => `skills.topic-${n}`);
