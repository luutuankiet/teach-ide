<script lang="ts">
  // What every mark on the Map means, drawn by the code that draws the Map.
  import { doneOf, drawFlag, drawMark, FLAG, HEAT_WORDS, type Mark, type MarkDrawing, type MarkLook } from '../../../lib/map-marks';
  import type { LearningGraph } from '../../../lib/learning-graph';

  let { graph, look, ink, heat, any, session = false, picked = false, left = false, here = false, open: wanted = false, onlegend }: { graph: LearningGraph; look: MarkLook & { warm: string; accent: string; dim: string }; ink: string; heat: boolean; any: boolean; left?: boolean; picked?: boolean; session?: boolean; here?: boolean; open?: boolean; onlegend?: (open: boolean) => void } = $props();

  let open = $derived(wanted);
  let button = $state<HTMLButtonElement>();
  function set(to: boolean) { open = to; onlegend?.(to); }

  /** Out of the way for now; the saved choice stays. */
  export function fold() { open = false; }

  const sums = $derived(graph.nodes.filter((n) => n.kind === 'domain' || n.kind === 'unplaced').map((n) => graph.rollUp(n.id)));
  const add = (of: (s: (typeof sums)[number]) => number) => sums.reduce((n, s) => n + of(s), 0);
  const title = $derived(`${add(doneOf)} of ${add((s) => s.total)} items done`);

  const mark = (m: Partial<Mark> = {}): Mark => ({ proven: 0, charted: 0, doing: false, skipped: false, leaf: true, ...m });
  const PROGRESS: [string, string, Mark][] = $derived([
    ['Not started', 'topic', mark()], ['In progress', 'topic', mark({ doing: true })],
    ['Marked done by you', 'topic', mark({ charted: 1 })], ['Passed the grader', 'topic', mark({ proven: 1, charted: 1 })],
    ['Skipped', 'topic', mark({ skipped: true })],
    [`Fills up as items inside are done. ${left ? '3 left means 3 exercises still to do.' : '6/9 means 6 of 9 done.'}`, 'area', mark({ proven: 0.4, charted: 0.66, leaf: false })],
  ]);
  const kinds = $derived(new Set<string>(graph.nodes.map((n) => n.kind)));
  const ALL_SHAPES = [['Domain', 'domain'], ['Area', 'area'], ['Skill', 'skill'], ['Topic', 'topic'], ['Exercise', 'exercise'], ['Principle', 'principle']];
  const SHAPES = $derived(ALL_SHAPES.filter(([, kind]) => kinds.has(kind)));

  function blank(node: HTMLCanvasElement) {
    const ratio = devicePixelRatio || 1;
    node.width = node.height = 28 * ratio;
    const c = node.getContext('2d')!;
    c.scale(ratio, ratio);
    return c;
  }
  const flag = (node: HTMLCanvasElement, cleared: boolean) => drawFlag(blank(node), 14 - FLAG.w / 2, 14 - FLAG.h / 2, cleared, look);
  function icon(node: HTMLCanvasElement, d: Partial<MarkDrawing>) {
    const c = blank(node);
    drawMark(c, { kind: 'topic', x: 14, y: 14, r: 6, mark: mark(), ink, look, ...d });
  }
</script>

{#snippet row(words: string, d: Partial<MarkDrawing>)}
  <li><canvas {@attach (node) => icon(node, d)} aria-hidden="true"></canvas><span>{words}</span></li>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="legend" onkeydown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); set(false); button?.focus(); } }}>
  {#if open}
    <div class="body" id="map-legend">
      <p>{add((s) => s.passed)} passed · {add((s) => s.selfDone)} marked done · {add((s) => s.inProgress)} in progress</p>
      <h4>Progress</h4>
      <ul>{#each PROGRESS as [words, kind, m] (words)}{@render row(words, { kind, mark: m })}{/each}</ul>
      {#if picked}
        <ul><li><svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true"><rect width="11" height="11" rx="2.5" fill={look.fg} /><path d="M2.6 5.8 4.7 7.9 8.5 3.4" fill="none" stroke={look.bg} stroke-width="1.8" /></svg><span>Picked. A dash: part of it.</span></li></ul>
      {/if}
      {#if session}
        <h4>Focus session</h4>
        <ul class="two">
          <li><canvas {@attach (node) => flag(node, false)} aria-hidden="true"></canvas><span>Left to do</span></li>
          <li><canvas {@attach (node) => flag(node, true)} aria-hidden="true"></canvas><span>Cleared</span></li>
        </ul>
        <p>On a branch, 2/5 beside the flag means 2 of its 5 session exercises are cleared.</p>
      {/if}
      {#if heat}
        <h4>Recent practice, last 12 weeks</h4>
        {#if !any}<p>No practice in the last 12 weeks</p>
        {:else}
          <ul class="two bands">{#each [0, 1, 2, 3, 4] as step (step)}{@render row(HEAT_WORDS[step], { kind: 'area', step, mark: mark({ proven: 0.5, charted: 0.5, leaf: false }) })}{/each}</ul>
          <p>The wider and stronger the band around an item, the more you practised it and what is inside it. Newer work counts more. Compared with the busiest item of the same kind.</p>
        {/if}
      {/if}
      <h4>Shapes, widest first</h4>
      <ul class="two">{#each SHAPES as [words, kind] (kind)}{@render row(words, { kind })}{/each}</ul>
      <h4>Lines and colours</h4>
      <ul>
        <li><i class="line" aria-hidden="true"></i><span>Plain line: belongs under</span></li>
        {@render row('Dashed: a guess, not confirmed by you', { guess: true })}
        {#if kinds.has('unplaced')}{@render row('Not placed yet: exercises without a skill or topic', { kind: 'unplaced', guess: true })}{/if}
        {#if here}<li><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke={look.warm} stroke-width="2" /></svg><span>Orange ring: you are here, your latest try</span></li>{/if}
      </ul>
    </div>
  {/if}
  <button type="button" bind:this={button} aria-expanded={open} aria-controls="map-legend" onclick={() => set(!open)}>
    Legend · {title}<svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d={open ? 'M3 6l5 5 5-5' : 'M3 10l5-5 5 5'} fill="none" stroke="currentColor" stroke-width="1.6" /></svg>
  </button>
</div>

<style>
  .legend { position: absolute; left: 8px; bottom: 8px; display: flex; flex-direction: column; max-width: calc(100% - 16px); max-height: calc(100% - 16px); box-sizing: border-box; border: 1px solid var(--line, #383838); border-radius: 4px; background: var(--bg, #1e1e1e); color: var(--fg, #d0d0d0); font-size: 12px; line-height: 16px; }
  .body { width: 300px; max-width: 100%; box-sizing: border-box; min-height: 0; overflow-y: auto; padding: 6px 9px; border-bottom: 1px solid var(--line, #383838); }
  button { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 26px; padding: 4px 9px; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
  h4 { margin: 5px 0 1px; font-size: 12px; font-weight: 600; }
  p { margin: 0; color: var(--dim, #a0a0a0); }
  ul { margin: 0; padding: 0; list-style: none; }
  .two { display: grid; grid-template-columns: 1fr 1fr; }
  .bands { grid-auto-rows: 30px; }
  li { display: flex; align-items: center; gap: 4px; min-height: 21px; }
  .line { flex: none; width: 20px; margin: 0 4px; border-top: 1.5px solid var(--dim, #a0a0a0); }
  li svg { flex: none; box-sizing: content-box; width: 16px; padding: 0 6px; }
  canvas { flex: none; width: 28px; height: 28px; margin: -2px 0; }
</style>
