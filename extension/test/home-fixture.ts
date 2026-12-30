// The data of the exercise home for an invented learner with as many exercises as asked for.
import type { HomeData, HomeExercise } from '../src/home/data.ts';
import { mapInput } from './map-fixture.ts';

const CORE = { done: 'passed', attempted: 'trying', new: 'made' } as const;

export function homeFixture(count: number, changes: Partial<HomeData> = {}): HomeData {
  const input = mapInput(count);
  const exercises = input.exercises.map((e, n): HomeExercise => {
    const topicPath = `/learner/exercises/project/teaching-exercises/${e.topic}`;
    return { ...e, dir: `${topicPath}/${e.name}`, path: `${topicPath}/${e.name}`, topicPath, title: `Exercise ${n}`, coreState: CORE[e.state as keyof typeof CORE],
      ...(e.state === 'done' ? { byHand: false } : {}), level: null, tags: [], tries: 0, firstTry: null, last: null, byDay: {}, project: null };
  });
  return { ...input, exercises, missing: [], activity: [], roadmapStatus: { status: 'none', message: 'There is no roadmap on this computer yet.' },
    skillSource: 'starter', skillCounts: {}, focus: { version: 1, sessions: {}, active: null }, mapState: null, problems: [], ...changes };
}

/** Tries of today, more on some subjects than on others. */
export function practise(exercises: HomeExercise[]) {
  const today = new Date().toLocaleDateString('sv');
  exercises.forEach((e, n) => { if (n % 10 < 6) e.byDay = { [today]: [1 + (n % 10) ** 2, n % 2] }; });
}
