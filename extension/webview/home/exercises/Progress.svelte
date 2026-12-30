<!-- How far the learner is, and the tries of each day. The words say all that the two pictures show. -->
<script lang="ts">
  import type { HomeData } from '../../../src/home/data';
  import { countStates, weeksOf, type CoreState } from './list';
  let { data, daysOpen = $bindable() }: { data: HomeData; daysOpen: boolean } = $props();

  const WEEKS = 26, STEP = 12;
  const counts = $derived(countStates(data.exercises));
  const bars: CoreState[] = ['passed', 'marked', 'trying'];
  const weeks = $derived(weeksOf(data.activity, WEEKS));
  const active = $derived(weeks.flat().filter((day) => day.tries).reverse());
  const sum = (key: 'tries' | 'passes') => active.reduce((total, day) => total + day[key], 0);
  const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
  const heat = (tries: number) => (tries === 0 ? 0 : tries < 3 ? 1 : tries < 6 ? 2 : 3);
  const dayText = (day: { d: string; tries: number; passes: number }) => `${day.d}: ${many(day.tries, 'try', 'tries')}, ${day.passes} passed`;
</script>

<section aria-label="Progress">
  <div class="total">
    <p><strong>{counts.passed} of {data.exercises.length} passed</strong></p>
    <div class="bar" aria-hidden="true">{#each bars as state (state)}<span class={state} style:flex-grow={counts[state]}></span>{/each}<span style:flex-grow={counts.made}></span></div>
    <p class="dim">{counts.marked} marked by you, {counts.trying} trying, {counts.made} not started</p>
  </div>
  <div class="activity">
    <svg width={WEEKS * STEP} height={7 * STEP} aria-hidden="true">
      {#each weeks as week, x (week[0].d)}{#each week as day, y (day.d)}
        <rect x={x * STEP + 1} y={y * STEP + 1} width="9" height="9" rx="1" class="heat{heat(day.tries)}"><title>{dayText(day)}</title></rect>
      {/each}{/each}
    </svg>
    <p class="dim">Last {WEEKS} weeks: {active.length ? `${many(sum('tries'), 'try', 'tries')} on ${many(active.length, 'day', 'days')}, ${sum('passes')} passed` : 'no tries'}</p>
    {#if active.length}
      <details bind:open={daysOpen}><summary>Day by day</summary><ul>{#each active as day (day.d)}<li>{dayText(day)}</li>{/each}</ul></details>
    {/if}
  </div>
</section>

<style>
  section { display: flex; flex-wrap: wrap; gap: 12px 40px; padding: 12px; }
  .total { flex: 1 1 240px; max-width: 420px; }
  p { margin: 0 0 6px; }
  strong { font-size: 16px; font-weight: 600; }
  .dim, summary { color: var(--dim); font-size: 12px; }
  .bar { display: flex; height: 8px; margin-bottom: 6px; border: 1px solid var(--edge); border-radius: 2px; overflow: hidden; }
  .bar span { flex: 0 0 0; }
  .passed { background: var(--accent); }
  .marked { background: repeating-linear-gradient(45deg, var(--accent) 0 2px, transparent 2px 5px); }
  .trying { background: var(--warm); }
  svg { display: block; max-width: 100%; margin-bottom: 4px; }
  rect { fill: var(--accent); stroke: var(--accent); stroke-width: 1; }
  .heat0 { fill: transparent; stroke: var(--dim); stroke-opacity: .35; }
  .heat1 { fill-opacity: .3; stroke-opacity: .3; }
  .heat2 { fill-opacity: .6; stroke-opacity: .6; }
  summary { cursor: pointer; }
  ul { max-height: 160px; margin: 4px 0; padding-left: 20px; overflow: auto; font-size: 12px; }
</style>
