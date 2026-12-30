// The types of what the pages of the exercise home show. home.ts reads it. No editor code here.
import type { GraphExercise, LearningGraphInput } from '../lib/web/src/lib/learning-graph';
import type { MapState } from '../lib/web/src/lib/map-types';

/** One exercise, as `homeData` in the plugin's home-data.mjs returns it. */
export type HomeExercise = GraphExercise & {
  dir: string; topicPath: string; title: string; coreState: 'made' | 'trying' | 'passed' | 'marked';
  level: string | null; tags: string[]; tries: number; firstTry: boolean | null; last: string | null;
  byDay: Record<string, [tries: number, passes: number]>; project: string | null;
};
export type HomeProblem = { code: string; file: string; message: string };
export type FocusSession = Record<string, unknown>;
/** All that the pages show. It can go to the learning graph as it is. */
export type HomeData = Omit<LearningGraphInput, 'exercises'> & {
  exercises: HomeExercise[];
  missing: unknown[];
  activity: { d: string; tries: number; passes: number }[];
  roadmapStatus: { status: 'ok' | 'none' | 'unreadable' | 'all-broken'; message: string | null };
  skillSource: 'own' | 'starter' | 'none';
  skillCounts: Record<string, { state: string; isGroup: boolean; passed: number; trying: number; made: number }>;
  focus: { version: 1; sessions: Record<string, FocusSession>; active: string | null };
  mapState: MapState | null;
  problems: HomeProblem[];
};
