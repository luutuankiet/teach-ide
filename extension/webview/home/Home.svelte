<script lang="ts">
  // The frame: navigation, refresh, loading and problems. What a page shows is the page's own.
  import type { HomeData } from '../../src/home/data';
  import type { FromHome, HomeView, PageId, Target, ToHome } from '../../src/home/messages';
  import { changes } from './focus/changes.svelte';
  import { PAGES } from './pages';
  import SearchField from './search/SearchField.svelte';
  import { buildLearningGraph } from '../../src/lib/web/src/lib/learning-graph';
  import { tick, untrack } from 'svelte';
  import { itemIdOf } from './focus/sessions';
  import ItemMenu from './shared/ItemMenu.svelte';
  import { type MenuItem } from './shared/item-menu.svelte';
  import Problems from './shared/Problems.svelte';

  let { start, send, keep }: { start: HomeView | null; send: (message: FromHome) => void; keep: (view: HomeView) => void } = $props();
  // svelte-ignore state_referenced_locally
  let view = $state.raw<HomeView | null>(start);
  let data = $state.raw<HomeData | null>(null);
  let busy = $state(false), failed = $state('');
  // The page is drawn again when a saved view arrives after it, so that it starts from that view.
  let restored = $state(0);
  let field: SearchField;

  const now = $derived<HomeView>(view ?? { page: 'exercises', pages: {} });
  const page = $derived(PAGES.find(({ id }) => id === now.page)!);

  // Only the menu asks, so the graph is not built before it opens.
  const graph = $derived(data && buildLearningGraph(data));
  /** False only for an item of a session that is not on this computer. */
  const isOnMap = (id: string) => { const at = graph?.resolve(id); return !!at && !!graph?.node(at); };
  /** Where "Show on Map" was chosen: the way back. */
  let origin = $state.raw<{ page: PageId; isSearch: boolean; dir?: string } | null>(null);
  function showOnMap(id: string, isSearch: boolean, dir?: string) {
    origin = { page: page.id === 'map' ? origin?.page ?? 'exercises' : page.id, isSearch, dir };
    change({ page: 'map', pages: { ...now.pages, map: { ...now.pages.map, show: id } } });
    restored++;
  }
  async function goBack() {
    if (!origin) return;
    const { page: id, isSearch, dir } = origin;
    go(id);
    await tick();
    if (isSearch) field.reopen();
    else document.querySelector<HTMLElement>(`main li[data-dir="${CSS.escape(dir ?? '')}"] [data-stop]`)?.focus({ preventScroll: true });
  }

  // The picks outlive the tab: they are saved with the view of the Map, whichever page they were made on.
  const savedPicks = (from: HomeView | null) => { const ids = from?.pages.map?.picked; return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []; };
  // svelte-ignore state_referenced_locally
  if (start) changes.picks = savedPicks(start);
  $effect(() => {
    const picked = $state.snapshot(changes.picks);
    untrack(() => { if (JSON.stringify(picked) !== JSON.stringify(savedPicks(view))) change({ ...now, pages: { ...now.pages, map: { ...now.pages.map, picked } } }); });
  });

  /** A choice from the menu of the side bar. It waits for the data that has the exercise. */
  let wanted: Extract<ToHome, { type: 'item' }> | null = null;
  let notice = $state('');
  function takeWanted(isLast: boolean) {
    const exercise = wanted && data?.exercises.find(({ dir }) => dir === wanted!.dir);
    if (!wanted || (!exercise && !isLast)) return;
    const { action } = wanted;
    wanted = null;
    if (!exercise) notice = 'This exercise is not in the exercise home.';
    else if (action === 'pick') { changes.setPicked(itemIdOf(exercise), true); if (page.id !== 'map') go('exercises'); }
    // The Map has every listed exercise, if only under "Not placed yet".
    else showOnMap(itemIdOf(exercise), false, exercise.dir);
  }

  export function receive(message: ToHome) {
    if (message.type === 'data') { data = message.data; failed = ''; field.again(); takeWanted(false); }
    if (message.type === 'item') { wanted = message; notice = ''; takeWanted(!busy && !!data); }
    if (message.type === 'busy' && !message.busy) takeWanted(true);
    if (message.type === 'saved') changes.receive(message);
    if (message.type === 'busy') busy = message.busy;
    if (message.type === 'failed') failed = message.message;
    if (message.type === 'found') field.receive(message.id, message.found);
    if (message.type === 'view' && !view) { view = message.view; changes.picks = [...new Set([...savedPicks(view), ...changes.picks])]; restored++; }
  }
  function change(next: HomeView) { view = next; keep(next); }
  const go = (id: PageId) => { origin = null; notice = ''; change({ ...now, page: id }); };
  /** The page reads its view when it is built, so it is built again even when it is already open. */
  function goTo(target: Target) {
    const id: PageId = target.kind === 'skill' ? 'skills' : 'roadmaps';
    change({ page: id, pages: { ...now.pages, [id]: { ...now.pages[id], target } } });
    restored++;
  }
</script>

<header>
  <nav aria-label="Pages">
    {#each PAGES as { id, title } (id)}
      <button class="tab" aria-current={id === page.id ? 'page' : undefined} onclick={() => go(id)}>{title}</button>
    {/each}
  </nav>
  <SearchField bind:this={field} {send} go={goTo} exercises={data?.exercises ?? []} />
  <button class="button" disabled={busy} onclick={() => send({ type: 'refresh' })}>Refresh</button>
</header>
<ItemMenu {isOnMap} showOnMap={(item: MenuItem) => showOnMap(item.id, item.from === 'search', item.exercise?.dir)} />
{#if origin && page.id === 'map'}<div class="back"><button class="button" onclick={goBack}>← Back to {origin.isSearch ? 'search' : PAGES.find(({ id }) => id === origin!.page)!.title}</button></div>{/if}
{#if notice}<p class="notice" role="status">{notice} <button class="button" onclick={() => { notice = ''; }}>Close</button></p>{/if}
{#if failed}<p class="failed" role="alert">The exercises could not be read: {failed}</p>{/if}
<Problems problems={data?.problems ?? []} />
<main aria-label={page.title} aria-busy={busy}>
  {#if data}
    {#key `${page.id} ${restored}`}
      <page.component {data} {send} view={now.pages[page.id] ?? {}} setView={(own) => change({ ...now, pages: { ...now.pages, [page.id]: own } })} />
    {/key}
  {:else if !failed}<p class="loading" role="status">Loading your exercises...</p>{/if}
</main>

<style>
  header { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; padding: 6px 12px; border-bottom: 1px solid var(--line); }
  nav { display: flex; flex-wrap: wrap; margin-right: auto; }
  .tab { padding: 6px 9px; border: 0; border-bottom: 2px solid transparent; background: none; color: var(--dim); font: inherit; cursor: pointer; }
  .tab:hover { color: var(--fg); }
  .tab[aria-current] { border-bottom-color: var(--accent); color: var(--fg); }
  main { flex: 1; min-height: 0; overflow: auto; }
  p { margin: 0; padding: 12px; }
  .back { padding: 6px 12px 2px; }
  .failed { color: var(--vscode-errorForeground); }
</style>
