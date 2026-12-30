<!-- The roadmaps: a list with progress, and the chosen one as an outline or a graph. Read only. -->
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { PageProps } from '../page-props';
  import { showItem, targetOf } from '../shared/target';
  import Graph from './Graph.svelte';
  import Outline from './Outline.svelte';
  import StepDetail from './StepDetail.svelte';
  import { exercisesOf, progressOf, stepsOf, treeOf } from './steps';

  let { data, view, setView, send }: PageProps = $props();
  // svelte-ignore state_referenced_locally
  const start = view;
  const text = (value: unknown) => (typeof value === 'string' ? value : null);
  let chosen = $state(text(start.roadmap)), open = $state(text(start.open));
  let mode = $state(start.mode === 'graph' || start.mode === 'outline' ? start.mode : null);
  let width = $state(0);   // 0 until the page is measured, so that the graph is drawn once, at its real size

  let box: HTMLElement;

  // A search result: its roadmap, preferably the one chosen last, and the step in it.
  const target = targetOf(start);
  // svelte-ignore state_referenced_locally
  const holders = target ? data.roadmaps.filter(({ id, nodes }) => (target.kind === 'roadmap' ? id === target.id : nodes.some((node) => node.id === target.id))) : [];
  // svelte-ignore state_referenced_locally
  const holder = holders.find(({ id }) => id === chosen) ?? holders[0];
  let jump = holder ? target!.id : null;
  if (holder) { chosen = holder.id; open = target!.kind === 'roadmap' ? null : target!.id; }
  onMount(() => { if (start.target !== undefined) keep(); });
  $effect(() => {
    if (!width || jump === null) return;
    const id = jump;
    jump = null;
    void tick().then(() => showItem(box, id, target!.kind !== 'roadmap'));
  });

  const narrow = $derived(width < 700);
  const shown = $derived(mode ?? (narrow ? 'outline' : 'graph'));
  const roadmap = $derived(data.roadmaps.find(({ id }) => id === chosen) ?? data.roadmaps[0]);
  const steps = $derived(roadmap ? stepsOf(roadmap) : []);
  const step = $derived(steps.find(({ id }) => id === open));
  const keep = () => setView({ roadmap: chosen, open, mode });
  function toggle(id: string) { open = open === id ? null : id; keep(); }
  function show(id: string) { open = id; keep(); }
</script>

{#snippet detail()}
  {#if step && roadmap}<StepDetail {step} {steps} {roadmap} exercises={data.exercises} {send} onopen={show} onclose={() => toggle(step.id)} />{/if}
{/snippet}

<div class="page" bind:this={box} bind:clientWidth={width}>
  <h2>Roadmaps</h2>
  {#if roadmap}
    <ul class="roadmaps" aria-label="Your roadmaps">
      {#each data.roadmaps as one (one.id)}
        {const { done, all } = $derived(progressOf(stepsOf(one)))}
        <li><button class="button" aria-pressed={one === roadmap} data-id={one.id} onclick={() => { chosen = one.id; open = null; keep(); }}>
          <strong>{one.title}</strong> <span>{done} of {all} steps passed</span> <progress value={done} max={all || 1} aria-hidden="true"></progress>
        </button></li>
      {/each}
    </ul>
    {#if roadmap.summary}<p>{roadmap.summary}</p>{/if}
    <div class="modes" role="group" aria-label="Show as">
      {#each ['outline', 'graph'] as const as one (one)}
        <button class="button" aria-pressed={shown === one} onclick={() => { mode = one; keep(); }}>{one === 'graph' ? 'Graph' : 'Outline'}</button>
      {/each}
    </div>
    {#if width}<div class={{ split: true, narrow }}>
      <div class="steps">
        {#if shown === 'graph'}<Graph {roadmap} {steps} {open} onopen={toggle} />
        {:else}
          <Outline tree={treeOf(steps)} {open} onopen={toggle} detail={narrow ? detail : undefined}
            note={(one) => { const n = exercisesOf(one, data.exercises).length; return n ? `, ${n} ${n === 1 ? 'exercise' : 'exercises'}` : ''; }} />
        {/if}
      </div>
      {#if step && !(narrow && shown === 'outline')}<aside>{@render detail()}</aside>{/if}
    </div>{/if}
  {:else}
    <p>{data.roadmapStatus.message ?? 'There is no roadmap to show.'}</p>
    {#if data.roadmapStatus.status === 'none'}
      <p>You may not have made one yet. To get one, ask Claude Code: "Use the teach-ide skill to make a roadmap for what I want to learn."</p>
      <p>If you made roadmaps in the web IDE (gh-md-editor) with sync on, they reach this computer only when all of this is true:</p>
      <ul><li>the web IDE here is version 0.205.0 or newer,</li><li>it was restarted after the update,</li><li>its Map was opened once with sync on.</li></ul>
      <p>This page cannot see which of these is the reason. Press Refresh after a change.</p>
    {/if}
  {/if}
</div>

<style>
  .page { padding: 4px 16px 16px; line-height: 1.5; overflow-wrap: anywhere; }
  h2 { font-size: 16px; font-weight: 600; }
  .roadmaps { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
  .roadmaps .button { display: grid; gap: 2px; text-align: left; }
  progress { width: 100%; height: 6px; accent-color: var(--accent); }
  [aria-pressed='true'] { outline: 2px solid var(--accent); outline-offset: -1px; }
  [aria-pressed]:focus-visible { outline: 2px solid var(--vscode-focusBorder); outline-offset: 2px; }
  .modes { display: flex; gap: 6px; margin: 12px 0 8px; }
  .split { display: flex; align-items: start; gap: 16px; }
  .steps { flex: 1 1 0; min-width: 0; }
  aside { position: sticky; top: 8px; flex: 0 0 300px; max-height: 85vh; overflow: auto; }
  .narrow { flex-direction: column; } .narrow .steps { width: 100%; flex: none; } .narrow aside { position: static; width: 100%; flex: none; max-height: none; }
</style>
