<!-- The exercise list: progress, filters, and the exercises by topic. -->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import type { FromHome } from '../../../src/home/messages';
  import type { PageProps } from '../page-props';
  import PickBar from '../focus/PickBar.svelte';
  import NoExercises from '../shared/NoExercises.svelte';
  import { filterTopics, isOpen, levelsOf, readListView, STATE_NAMES, topicsOf } from './list';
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
  // A filter shows what it found, so every topic is open. One closed meanwhile is closed only until the filter changes.
  let closed = $state<string[]>([]);
  $effect(() => { void [mine.text, mine.state, level]; closed = []; });
  const open = $derived(new Set(shown.flatMap(({ path }) => ((isFiltered ? !closed.includes(path) : isOpen(mine.groups, topics, path)) ? path : []))));
  let filtersHeight = $state(0);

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

  function setOpen(paths: string[], to: boolean) {
    if (isFiltered) closed = to ? closed.filter((path) => !paths.includes(path)) : [...new Set([...closed, ...paths])];
    else mine.groups = { ...mine.groups, ...Object.fromEntries(paths.map((path) => [path, to])) };
  }
  /** Closing a topic from its stuck header takes the rows above the view away. The header then stays where it was. */
  async function toggle(path: string, header: HTMLElement) {
    const from = header.getBoundingClientRect().top;
    setOpen([path], !open.has(path));
    await tick();
    const moved = header.getBoundingClientRect().top - from;
    if (moved < 0) header.closest('main')?.scrollBy(0, moved);
  }
  const setAll = (to: boolean) => setOpen((isFiltered ? shown : topics).map(({ path }) => path), to);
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

  /** The browser counts a row under the stuck header or the picks bar as in view, and does not scroll. Not for the mouse: a row that moves loses its click. */
  function onFocus({ target }: FocusEvent) {
    const own = target as HTMLElement, line = own.closest('li, h3')!, row = line.getBoundingClientRect();
    if (!own.matches(':focus-visible')) return;
    const above = line.matches('li') ? list!.previousElementSibling!.getBoundingClientRect().bottom + own.closest('section')!.querySelector('h3')!.offsetHeight - row.top : 0;
    const below = row.bottom - (list!.nextElementSibling?.getBoundingClientRect().top ?? Infinity);
    if (above > 0 || below > 0) list!.closest('main')!.scrollBy(0, above > 0 ? -above : below);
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
  <div class="filters" role="group" aria-label="Filters" bind:offsetHeight={filtersHeight}>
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
    {#if shown.length}
      <button class="button" onclick={() => setAll(true)}>Expand all</button>
      <button class="button" onclick={() => setAll(false)}>Collapse all</button>
    {/if}
  </div>
  <div bind:this={list} style:--above="{filtersHeight}px">
    {#each shown as topic (topic.path)}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <section onkeydown={onKey} onfocusin={onFocus}>
        <h3><button data-stop aria-expanded={open.has(topic.path)} title={[topic.title, topic.place].filter(Boolean).join('\n')} onclick={(event) => toggle(topic.path, event.currentTarget)}>
          <span class="arrow" aria-hidden="true">{open.has(topic.path) ? '▾' : '▸'}</span><span class="name">{topic.title}</span>
          <span class="dim counts">{topic.passed}/{topic.total} passed{topic.marked ? `, ${topic.marked} marked` : ''}{isFiltered ? `, ${topic.rows.length} shown` : ''}</span>
          {#if topic.place}<span class="dim place"><bdi>{topic.place}</bdi></span>{/if}
        </button></h3>
        {#if open.has(topic.path)}<ul>{#each topic.rows as e (e.dir)}<Row {e} send={sendFromRow} />{/each}</ul>{/if}
      </section>
    {:else}<p>No exercise matches these filters.</p>{/each}
  </div>
  <PickBar {data} {send} />
{:else}<div class="text"><NoExercises {send} /></div>{/if}

<style>
  .filters { position: sticky; top: 0; z-index: 3; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 8px 12px; border-block: 1px solid var(--line); background: var(--bg); }
  input, select { box-sizing: border-box; min-width: 0; height: 26px; padding: 2px 6px; border: 1px solid var(--vscode-input-border, var(--edge)); border-radius: 2px; color: var(--vscode-input-foreground); background: var(--vscode-input-background); font: inherit; }
  input { flex: 0 1 240px; }
  .count { margin-right: auto; color: var(--dim); font-size: 12px; }
  h3 { position: sticky; top: var(--above); z-index: 1; margin: 0; background: var(--bg); font-size: 13px; font-weight: 600; }
  h3 button { display: flex; align-items: baseline; gap: 0 8px; box-sizing: border-box; width: 100%; height: 30px; padding: 6px 12px; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  h3 button:hover { background: var(--vscode-list-hoverBackground); }
  .arrow { flex: none; width: 8px; }
  /* One line, whatever the names are. The full ones are in the tooltip. */
  .name, .counts, .place { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name { flex: 0 1 auto; }
  .counts { flex: none; max-width: 55%; }
  .dim { color: var(--dim); font-size: 12px; font-weight: 400; }
  .place { flex: 1 1 0; direction: rtl; text-align: left; }
  /* Keeps a focused row clear of the filters and the stuck header above it, and of the picks bar below. */
  section :global([data-stop]) { scroll-margin: calc(var(--above) + 36px) 0 50px; }
  ul { margin: 0 0 6px; padding: 0; list-style: none; }
  p { padding: 4px 12px; }
</style>
