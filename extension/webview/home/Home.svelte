<script lang="ts">
  // The frame: navigation, refresh, loading and problems. What a page shows is the page's own.
  import type { HomeData } from '../../src/home/data';
  import type { FromHome, HomeView, PageId, Target, ToHome } from '../../src/home/messages';
  import { changes } from './focus/changes.svelte';
  import { PAGES } from './pages';
  import SearchField from './search/SearchField.svelte';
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

  export function receive(message: ToHome) {
    if (message.type === 'data') { data = message.data; failed = ''; field.again(); }
    if (message.type === 'saved') changes.receive(message);
    if (message.type === 'busy') busy = message.busy;
    if (message.type === 'failed') failed = message.message;
    if (message.type === 'found') field.receive(message.id, message.found);
    if (message.type === 'view' && !view) { view = message.view; restored++; }
  }
  function change(next: HomeView) { view = next; keep(next); }
  const go = (id: PageId) => change({ ...now, page: id });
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
  <SearchField bind:this={field} {send} go={goTo} />
  <button class="button" disabled={busy} onclick={() => send({ type: 'refresh' })}>Refresh</button>
</header>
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
  .failed { color: var(--vscode-errorForeground); }
</style>
