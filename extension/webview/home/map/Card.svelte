<script lang="ts">
  // The selected item, beside the map.
  import type { ExerciseAction } from '../../../src/home/messages';
  import { practiceLine, type Practice } from '../../../src/lib/web/src/lib/map-practice';
  import type { LearningGraph } from '../../../src/lib/web/src/lib/learning-graph';

  type Props = { graph: LearningGraph; id: string; left: string | null; practice: Practice | null; isPinned: boolean; dir: string | null;
    onselect: (id: string | null) => void; onreset: () => void; onexercise: (action: ExerciseAction, dir: string) => void };
  let { graph, id, left, practice, isPinned, dir, onselect, onreset, onexercise }: Props = $props();
  const KINDS: Record<string, string> = { unplaced: 'Not placed yet' };
  const STATES = { done: 'Done', attempted: 'In progress', new: 'Not started' };

  let card = $state<HTMLElement>();
  const node = $derived(graph.node(id));
  const above = $derived(graph.upward(id).slice(1).reverse().flatMap((up) => graph.node(up) ?? []));
  const sum = $derived(graph.rollUp(id));
  const stateText = $derived(!node?.state ? null : node.state === 'done' && node.byHand ? 'Marked done by you' : STATES[node.state]);
  export function focus() { (card?.querySelector<HTMLElement>('.main') ?? card)?.focus(); }
</script>

{#if node}
  <section bind:this={card} tabindex="-1" aria-label="Selected item">
    <header><span class="dim">{KINDS[node.kind] ?? node.kind[0].toUpperCase() + node.kind.slice(1)}{node.archived ? ', archived' : ''}</span>
      <button type="button" class="button" onclick={() => onselect(null)}>Close</button></header>
    <h2>{node.title}</h2>
    {#if stateText}<p>{stateText}</p>{/if}
    {#if above.length}
      <h3>Belongs to</h3>
      <ul>{#each above as up (up.id)}<li><button type="button" class="link" onclick={() => onselect(up.id)}>{up.title}</button></li>{/each}</ul>
    {/if}
    {#if node.kind !== 'exercise'}
      <p>{sum.passed} passed, {sum.selfDone} marked done, {sum.inProgress} in progress, {sum.total} in all{left ? `. ${left}` : ''}</p>
    {/if}
    {#if practice}<p>Practice in the last 12 weeks: {practiceLine(practice)}</p>{/if}
    {#if node.text}<p class="dim">{node.text}</p>{/if}
    <div class="acts">
      {#if dir}
        <button type="button" class="button main" onclick={() => onexercise('open', dir)}>Open exercise</button>
        <button type="button" class="button" onclick={() => onexercise('reveal', dir)}>Show in list</button>
      {/if}
      {#if isPinned}<button type="button" class="button" onclick={onreset}>Reset position</button>{/if}
    </div>
  </section>
{/if}

<style>
  section { flex: none; box-sizing: border-box; width: 280px; padding: 8px 12px; overflow-y: auto; overflow-wrap: anywhere; border-left: 1px solid var(--line); line-height: 1.5; }
  header { display: flex; justify-content: space-between; align-items: center; }
  h2 { margin: 4px 0; font-size: 15px; font-weight: 600; }
  h3 { margin: 8px 0 0; font-size: 12px; font-weight: 600; }
  p { margin: 4px 0; }
  ul { margin: 0; padding: 0; list-style: none; }
  .dim { color: var(--dim); }
  .link { padding: 2px 0; border: 0; background: none; color: var(--accent); font: inherit; text-align: left; cursor: pointer; }
  .link:hover { text-decoration: underline; }
  .acts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  @media (max-width: 640px) { section { width: auto; max-height: 45%; border-left: 0; border-top: 1px solid var(--line); } }
</style>
