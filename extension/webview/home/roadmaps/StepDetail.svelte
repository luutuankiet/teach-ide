<!-- One step of a roadmap, or one skill: what it is, its state, the exercises that count for it. -->
<script lang="ts">
  import { tick } from 'svelte';
  import type { HomeExercise } from '../../../src/home/data';
  import type { FromHome } from '../../../src/home/messages';
  import type { Roadmap } from '../../../src/lib/web/src/lib/roadmap';
  import CopyPrompt from './CopyPrompt.svelte';
  import { EXERCISE_WORDS, exercisesOf, promptFor, STATES, type Step } from './steps';

  let { step, steps, roadmap, exercises, send, onopen, onclose }: {
    step: Step; steps: Step[]; roadmap: Roadmap | null;   // null: a skill
    exercises: readonly HomeExercise[]; send: (message: FromHome) => void; onopen: (id: string) => void; onclose: () => void;
  } = $props();
  const mine = $derived(exercisesOf(step, exercises));
  const before = $derived(steps.filter(({ id }) => step.prereqs?.includes(id)));

  let section: HTMLElement;
  /** The button that was pressed goes away, so the keyboard goes to the step itself. */
  async function leave(to: string, change: () => void) {
    const page = section.closest('main');
    change();
    await tick();
    page?.querySelector<HTMLElement>(`.steps [data-id="${CSS.escape(to)}"]`)?.focus();
  }
</script>

<section bind:this={section} aria-label={step.title}>
  <header><h3>{step.title}</h3><button class="button" onclick={() => leave(step.id, onclose)}>Close</button></header>
  <p><strong>{STATES[step.state].mark} {step.state}</strong>: {STATES[step.state].means}</p>
  {#if step.blurb}<p>{step.blurb}</p>{/if}
  {#if step.about}<p>{step.about}</p>{/if}
  {#if step.tailoring?.note}<p>Note: {step.tailoring.note}</p>{/if}
  {#if step.ref?.site === 'roadmap.sh'}
    <p><a href={`https://roadmap.sh/${encodeURIComponent(step.ref.roadmap)}`}>This roadmap on roadmap.sh</a></p>
  {/if}
  {#if before.length}
    <h4>Learn first</h4>
    <ul>{#each before as { id, title, state } (id)}<li><button class="link" onclick={() => leave(id, () => onopen(id))}>{title}</button> <small>{state}</small></li>{/each}</ul>
  {/if}
  <h4>Exercises</h4>
  {#if mine.length}
    <ul>
      {#each mine as { dir, title, topic, coreState } (dir)}
        <li><button class="link" onclick={() => send({ type: 'exercise', action: 'open', dir })}>{title}</button> <small>{topic}, {EXERCISE_WORDS[coreState]}</small></li>
      {/each}
    </ul>
  {:else}<p>No exercise counts for this yet.</p>{/if}
  {#key step.id}<CopyPrompt text={promptFor(step, roadmap)} />{/key}
</section>

<style>
  section { padding: 8px 12px; border: 1px solid var(--line); line-height: 1.5; overflow-wrap: anywhere; }
  header { display: flex; align-items: start; justify-content: space-between; gap: 8px; }
  h3 { margin: 0; font-size: 14px; } h4 { margin: 10px 0 2px; font-size: 13px; }
  p { margin: 6px 0; } ul { margin: 0; padding-left: 18px; }
  small { color: var(--dim); font-size: 12px; }
  a, .link { color: var(--accent); }
  .link { padding: 0; border: 0; background: none; font: inherit; text-align: left; cursor: pointer; }
  .link:hover { text-decoration: underline; }
</style>
