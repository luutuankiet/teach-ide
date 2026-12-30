// An invented learner whose texts give keyword search something to rank, and the questions to ask.
import type { HomeData } from '../src/home/data.ts';
import { homeFixture } from './home-fixture.ts';

const THINGS = ['generator', 'rate limiter', 'window function', 'foreign key', 'mock server', 'retry queue', 'cache', 'regex parser', 'rollback', 'k8s probe', 'memoize helper'];
const IDEAS = ['Yield rows one at a time', 'Throttle the calls before the service refuses them', 'Keep the history of a slowly changing dimension', 'Undo a half finished write', 'Test the parser without a network'];
const pick = <T>(from: T[], n: number) => from[n % from.length];

export function searchFixture(count: number): HomeData {
  const data = homeFixture(count);
  const exercises = data.exercises.map((e, n) => ({
    ...e, name: `${pick(THINGS, n).replaceAll(' ', '-')}-${n}`, title: `${pick(THINGS, n)} ${n}`, summary: `${pick(IDEAS, n)} with a ${pick(THINGS, n * 3 + 1)}.`,
    lesson: { ...e.lesson, pattern: pick(IDEAS, n * 7 + 2), principle: `Small steps make a ${pick(THINGS, n + 4)} safe`, tags: [pick(['python', 'sql', 'bash'], n)], skills: ['cte'], buildsOn: n ? [`${pick(THINGS, n - 1).replaceAll(' ', '-')}-${n - 1}`] : [] },
  }));
  const nodes = [
    { id: 'loads.basics', title: 'Loading basics', blurb: 'Read files and write tables' },
    { id: 'loads.idempotent', parent: 'loads.basics', title: 'Idempotent loads', blurb: 'Run it twice, get the same table', about: 'A retry must not add the same rows again. Use a primary key.', aliases: ['safe retry'], prereqs: ['loads.basics'] },
    { id: 'loads.access', title: 'Screen reader support', about: 'Accessibility of a report' },
  ];
  const skill = { id: 'skills.cte', title: 'Common table expression', blurb: 'Name a query and use it below', aliases: ['cte'] };
  return { ...data, exercises, roadmaps: [{ id: 'loads', title: 'Reliable loads', blurb: 'From a script to a pipeline', nodes }],
    progress: { 'loads.idempotent': 'learning' }, skillMap: { ...data.skillMap!, nodes: [...data.skillMap!.nodes, skill] } } as unknown as HomeData;
}

export const QUERIES = ['generator', 'gen', 'genrator', 'yield', 'rate limit', 'throttle', 'throtle calls', 'window function', 'partition by', 'row_number', 'scd', 'slowly changing dimension', 'undo',
  'roll back write', 'fk', 'pk', 'cte', 'k8s', 'kubernetes', 'memoise', 'regexp', 'a11y', 'idempotent', 'idempotnet loads', 'safe retry', 'how do I test the parser', 'the', 'python cache', 'retry queue 5', 'reliable', 'topic', 'lodaing', 'zzzz', 'stub network', 'primary key twice', 'Code'];
export const ODD = ['', '   ', '"', '"open', '*', 'gen*', 'AND', 'a AND', 'NEAR(', 'NEAR(a b, 2)', '-', '--', "'; DROP TABLE item_text; --", 'title:cache', '^', '(', '🙂', 'cache 🙂', '\0', '\\', '[.*+?', 'ı', 'x'.repeat(5000), 'cache '.repeat(1000)];
