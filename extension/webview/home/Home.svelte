<script lang="ts">
  // The frame: navigation, refresh, loading and problems. What a page shows is the page's own.
  import type { HomeData } from '../../src/home/data';
  import type { FromHome, HomeView, PageId, ToHome } from '../../src/home/messages';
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

  const now = $derived<HomeView>(view ?? { page: 'exercises', pages: {} });
  const page = $derived(PAGES.find(({ id }) => id === now.page)!);

  export function receive(message: ToHome) {
    if (message.type === 'data') { data = message.data; failed = ''; }
    if (message.type === 'busy') busy = message.busy;
    if (message.type === 'failed') failed = message.message;
    if (message.type === 'view' && !view) { view = message.view; restored++; }
  }
  function change(next: HomeView) { view = next; keep(next); }
  const go = (id: PageId) => change({ ...now, page: id });
</script>

<header>
  <nav aria-label="Pages">
    {#each PAGES as { id, title } (id)}
      <button class="tab" aria-current={id === page.id ? 'page' : undefined} onclick={() => go(id)}>{title}</button>
    {/each}
  </nav>
  <SearchField />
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
  header { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; padding: 6px 12px; border-bottom: 1px solid var(--line); }
  nav { display: flex; flex-wrap: wrap; margin-right: auto; }
  .tab { padding: 6px 9px; border: 0; border-bottom: 2px solid transparent; background: none; color: var(--dim); font: inherit; cursor: pointer; }
  .tab:hover { color: var(--fg); }
  .tab[aria-current] { border-bottom-color: var(--accent); color: var(--fg); }
  main { flex: 1; min-height: 0; overflow: auto; }
  p { margin: 0; padding: 12px; }
  .failed { color: var(--vscode-errorForeground); }
</style>
