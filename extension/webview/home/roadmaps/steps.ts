// What the Roadmaps and Skills pages work out from the data: states in words, the tree, the exercises of a step, the text for Claude.
import type { HomeExercise } from '../../../src/home/data';
import type { Roadmap, RoadmapNode } from '../../../src/lib/web/src/lib/roadmap';

/** The states of the plugin's nodeStates(), the same words as `teach` prints. */
export const STATES = {
  solid: { mark: '★', means: 'two or more exercises passed, on different days' },
  passed: { mark: '✓', means: 'an exercise for it is passed' },
  learning: { mark: '◐', means: 'started, no pass yet' },
  claimed: { mark: '◇', means: 'marked as known by hand, no exercise shows it' },
  skip: { mark: '–', means: 'left out on purpose' },
  new: { mark: '○', means: 'not started' },
} as const;
export type StepState = keyof typeof STATES;
export type Step = RoadmapNode & { state: StepState };
export type Branch = { step: Step; children: Branch[] };

const isState = (value: unknown): value is StepState => typeof value === 'string' && Object.hasOwn(STATES, value);

/** The steps with their states. `counts` holds them for the skill map; a roadmap has them on its nodes. */
export function stepsOf(roadmap: Roadmap, counts: Record<string, { state: string }> = {}): Step[] {
  return roadmap.nodes.map((node) => {
    const state = counts[node.id]?.state ?? (node as { state?: unknown }).state;
    return { ...node, state: isState(state) ? state : 'new' };
  });
}

/** The steps as a tree. A step whose parent is missing, or its own descendant, stands at the top. */
export function treeOf(steps: Step[]): Branch[] {
  const byId = new Map(steps.map((step) => [step.id, step]));
  const hasTop = (step: Step) => {
    const seen = new Set<string>();
    let at: Step | undefined = step;
    while (at && !seen.has(at.id)) { seen.add(at.id); at = byId.get(at.parent ?? ''); }
    return !at;
  };
  const parentOf = new Map(steps.map((step) => [step.id, byId.has(step.parent ?? '') && hasTop(step) ? step.parent : undefined]));
  const under = (parent?: string): Branch[] => steps.filter((step) => parentOf.get(step.id) === parent)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((step) => ({ step, children: under(step.id) }));
  return under();
}

/** The steps to learn: no milestones that hold other steps, and none that is left out. A topic with skills under it counts: it can be passed itself. */
export function progressOf(steps: Step[]) {
  const parents = new Set(steps.map((step) => step.parent));
  const own = steps.filter((step) => !(step.kind === 'milestone' && parents.has(step.id)) && step.state !== 'skip');
  return { done: own.filter((step) => step.state === 'solid' || step.state === 'passed').length, all: own.length };
}

/** The same rule as exercisesFor() in the plugin's learner-core.mjs. A test compares them. */
export const exercisesOf = (step: RoadmapNode, exercises: readonly HomeExercise[]) => exercises.filter(({ lesson }) =>
  [lesson?.nodes ?? []].flat().includes(step.id) || [lesson?.skills ?? []].flat().some((skill) => step.aliases?.includes(skill)));

export const EXERCISE_WORDS = { passed: 'passed', marked: 'marked done by hand', trying: 'in progress', made: 'not started' } as const;

/** What to paste in Claude Code to get an exercise that counts for this step. */
export function promptFor(step: RoadmapNode, roadmap: Roadmap | null): string {
  const skill = roadmap ? undefined : step.aliases?.[0];
  const id = skill ?? step.id;
  return [
    'Use the teach-ide skill to make one small exercise for me.',
    roadmap ? `It is for this step of my roadmap "${roadmap.title}": ${step.title} (${id}).` : `It is for this skill: ${step.title} (${id}).`,
    ...(step.blurb ? [`What it is about: ${step.blurb}`] : []),
    `First run \`teach brief --node ${id}\` to see what I have done for it.`,
    `Put "${id}" in \`${skill ? 'skills' : 'nodes'}\` in lesson.json, so that the exercise counts for it.`,
  ].join('\n');
}
