<!-- A roadmap drawn as boxes and lines, in a box that scrolls. Arrow keys go to the nearest step. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import type { Roadmap } from '../../../src/lib/web/src/lib/roadmap';
  import { layoutRoadmap, nearestInDirection } from '../../../src/lib/web/src/lib/roadmap-graph';
  import { STATES, type Step } from './steps';
  let { roadmap, steps, open, onopen }: { roadmap: Roadmap; steps: Step[]; open: string | null; onopen: (id: string) => void } = $props();
  const layout = $derived(layoutRoadmap(roadmap));
  const states = $derived(new Map(steps.map(({ id, state }) => [id, state])));
  const ARROWS: Record<string, 'up' | 'down' | 'left' | 'right'> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  let sheet: HTMLDivElement, scroll: HTMLDivElement;

  // The graph can be larger than its box: start at the open step, or at the first one.
  onMount(() => {
    const box = layout.boxes.find(({ id }) => id === open) ?? layout.boxes[0];
    if (!box) return;
    scroll.scrollLeft = box.x + box.w / 2 - scroll.clientWidth / 2;
    if (box.id === open) scroll.scrollTop = box.y + box.h / 2 - scroll.clientHeight / 2;
  });

  function key(e: KeyboardEvent, id: string) {
    if (!ARROWS[e.key]) return;
    e.preventDefault();
    const next = nearestInDirection(layout.boxes, id, ARROWS[e.key]);
    if (next) sheet.querySelector<HTMLElement>(`[data-id="${CSS.escape(next)}"]`)?.focus();
  }
</script>

<div class="scroll" bind:this={scroll}>
  <div class="sheet" bind:this={sheet} role="group" aria-label={`${roadmap.title}, as a graph`} style:width="{layout.width}px" style:height="{layout.height}px">
    <svg width={layout.width} height={layout.height} aria-hidden="true">
      {#each layout.edges as { from, to, kind, d } (`${kind} ${from} ${to}`)}<path class={kind} {d} />{/each}
    </svg>
    {#each layout.boxes as { id, node, role, x, y, w, h } (id)}
      {const state = $derived(states.get(id) ?? 'new')}
      <button class="{role} {state}" aria-expanded={open === id} data-id={id} title={`${node.title}: ${state}`} onclick={() => onopen(id)} onkeydown={(e) => key(e, id)}
        style:left="{x}px" style:top="{y}px" style:width="{w}px" style:height="{h}px">
        <span aria-hidden="true">{STATES[state].mark}</span><span class="title">{node.title}</span><span class="hidden">{state}</span>
      </button>
    {/each}
  </div>
</div>

<style>
  .scroll { overflow: auto; max-height: 75vh; border: 1px solid var(--line); }
  .sheet { position: relative; margin: 0 auto; }
  svg { position: absolute; inset: 0; }
  path { fill: none; stroke: var(--dim); stroke-opacity: .6; }
  .spine { stroke-width: 2; } .prereq { stroke-dasharray: 4 3; }
  button { position: absolute; box-sizing: border-box; display: flex; align-items: center; gap: 6px; padding: 2px 8px; border: 1px solid var(--dim); border-radius: 4px;
    background: var(--bg); color: var(--fg); font: inherit; font-size: 12px; text-align: left; cursor: pointer; }
  .title { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; line-height: 1.2; }
  .milestone { font-weight: 600; }
  .solid, .passed { border-color: var(--accent); } .solid { border-width: 2px; }
  .learning { border-color: var(--warm); } .skip { border-style: dashed; color: var(--dim); }
  [aria-expanded='true'] { box-shadow: 0 0 0 2px var(--accent); }
  button:focus-visible { outline: 2px solid var(--vscode-focusBorder); outline-offset: 2px; }
  .hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
