<!-- The exercise list: progress, filters, and the exercises by topic. -->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import type { FromHome } from '../../../src/home/messages';
  import type { PageProps } from '../page-props';
  import PickBar from '../focus/PickBar.svelte';
  import NoExercises from '../shared/NoExercises.svelte';
  import { filterTopics, levelsOf, readListView, STATE_NAMES, topicsOf } from './list';
  import Progress from './Progress.svelte';
  import Row from './Row.svelte';
  let { data, view, setView, send }: PageProps = $props();

  const mine = $state(untrack(() => readListView(view)));
  const topics = $derived(topicsOf(data));
  const levels = $derived(levelsOf(data.exercises));
  // A level that was saved but is gone would hide everything with no way to see why.
  const level = $derived(levels.includes(mine.level) ? mine.level : '');
  const shown = $derived(filterTopics(topics, { text: mine.text, state: mine.state, level }));
  const count = $derived(shown.reduce((sum, { rows }) => sum + rows.length, 0));
  const isFiltered = $derived(!!mine.text.trim() || mine.state !== 'all' || !!level);
  const folded = $derived(new Set(mine.folded));
  const allFolded = $derived(shown.every(({ path }) => folded.has(path)));

  let isFirst = true;
  $effect(() => {
    const now = $state.snapshot(mine);
    if (isFirst) isFirst = false; else untrack(() => setView(now));
  });

  let list = $state<HTMLElement>();
  onMount(() => {
    const scroller = list?.closest('main');
    if (!scroller) return;
    scroller.scrollTop = mine.scroll;
    let timer: ReturnType<typeof setTimeout>;
    const onScroll = () => { clearTimeout(timer); timer = setTimeout(() => { mine.scroll = scroller.scrollTop; }, 100); };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => { clearTimeout(timer); scroller.removeEventListener('scroll', onScroll); };
  });

  const toggle = (path: string) => { mine.folded = folded.has(path) ? mine.folded.filter((one) => one !== path) : [...mine.folded, path]; };
  const toggleAll = () => { mine.folded = allFolded ? [] : topics.map(({ path }) => path); };
  const clear = () => { mine.text = ''; mine.state = 'all'; mine.level = ''; };

  const stops = () => [...list!.querySelectorAll<HTMLElement>('[data-stop]')];
  /** The arrow keys go from title to title, past the buttons between them. */
  function onKey(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const all = stops(), last = all.length - 1;
    const here = all.indexOf((event.target as HTMLElement).closest('li, h3')!.querySelector<HTMLElement>('[data-stop]')!);
    const to = { ArrowDown: Math.min(here + 1, last), ArrowUp: Math.max(here - 1, 0), Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    all[to].focus();
  }

  /** A mark can make its row leave the filtered list. The keyboard then goes on at the row that took its place. */
  let leaving: { dir: string; at: number } | null = null;
  function sendFromRow(message: FromHome) {
    if (message.type === 'save' && 'mark' in message.save) {
      const { dir } = message.save.mark;
      leaving = { dir, at: stops().findIndex((stop) => stop.closest('li')?.dataset.dir === dir) };
    }
    send(message);
  }
  $effect(() => {
    void data;
    const was = leaving;
    leaving = null;
    if (was) void tick().then(() => {
      if (!list || document.activeElement !== document.body) return;
      const all = stops();
      all[Math.min(was.at, all.length - 1)]?.focus();
    });
  });
</script>

{#if data.exercises.length}
  <Progress {data} bind:daysOpen={mine.days} />
  <div class="filters" role="group" aria-label="Filters">
    <input type="text" aria-label="Filter by title or topic" placeholder="Filter by title or topic" bind:value={mine.text} />
    <select aria-label="State" bind:value={mine.state}>
      <option value="all">All states</option>
      <option value="todo">Hide passed and marked</option>
      {#each Object.entries(STATE_NAMES) as [state, name] (state)}<option value={state}>{name}</option>{/each}
    </select>
    {#if levels.length}
      <select aria-label="Level" value={level} onchange={(event) => { mine.level = event.currentTarget.value; }}>
        <option value="">All levels</option>
        {#each levels as name (name)}<option value={name}>{name}</option>{/each}
      </select>
    {/if}
    <span class="count" role="status">{isFiltered ? `${count} of ${data.exercises.length} shown` : ''}</span>
    {#if isFiltered}<button class="button" onclick={clear}>Clear filters</button>{/if}
    {#if shown.length}<button class="button" onclick={toggleAll}>{allFolded ? 'Unfold all' : 'Fold all'}</button>{/if}
  </div>
  <div bind:this={list}>
    {#each shown as topic (topic.path)}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <section onkeydown={onKey}>
        <h3><button data-stop aria-expanded={!folded.has(topic.path)} onclick={() => toggle(topic.path)}>
          <span class="arrow" aria-hidden="true">{!folded.has(topic.path) ? '▾' : '▸'}</span><span class="name">{topic.title}</span>
          <span class="dim">{topic.passed}/{topic.total} passed{topic.marked ? `, ${topic.marked} marked` : ''}{isFiltered ? `, ${topic.rows.length} shown` : ''}</span>
          {#if topic.place}<span class="dim place">{topic.place}</span>{/if}
        </button></h3>
        {#if !folded.has(topic.path)}<ul>{#each topic.rows as e (e.dir)}<Row {e} send={sendFromRow} />{/each}</ul>{/if}
      </section>
    {:else}<p>No exercise matches these filters.</p>{/each}
  </div>
  <PickBar {data} {send} />
{:else}<div class="text"><NoExercises {send} /></div>{/if}

<style>
  .filters { position: sticky; top: 0; z-index: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 8px 12px; border-block: 1px solid var(--line); background: var(--bg); }
  input, select { box-sizing: border-box; min-width: 0; height: 26px; padding: 2px 6px; border: 1px solid var(--vscode-input-border, var(--edge)); border-radius: 2px; color: var(--vscode-input-foreground); background: var(--vscode-input-background); font: inherit; }
  input { flex: 0 1 240px; }
  .count { margin-right: auto; color: var(--dim); font-size: 12px; }
  h3 { margin: 0; font-size: 13px; font-weight: 600; }
  h3 button { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; width: 100%; padding: 6px 12px; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  h3 button:hover { background: var(--vscode-list-hoverBackground); }
  .arrow { width: 8px; }
  .name { overflow-wrap: anywhere; }
  .dim { color: var(--dim); font-size: 12px; font-weight: 400; }
  .place { flex-basis: 100%; padding-left: 16px; overflow-wrap: anywhere; }
  /* Keeps a focused row clear of the filters above and the edge below. */
  section :global([data-stop]) { scroll-margin: 90px 0 50px; }
  ul { margin: 0 0 6px; padding: 0; list-style: none; }
  p { padding: 4px 12px; }
</style>
