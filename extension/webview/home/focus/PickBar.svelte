<!-- Under the exercise list: puts the picked exercises into the active session or a new one. -->
<script lang="ts">
  import type { HomeData } from '../../../src/home/data';
  import type { FromHome } from '../../../src/home/messages';
  import { changes } from './changes.svelte';
  import { sessionsOf } from './sessions';
  let { data, send }: { data: HomeData; send: (message: FromHome) => void } = $props();

  const active = $derived(sessionsOf(data).active);
  const count = $derived(changes.picks.length);
  const many = (n: number) => (n === 1 ? '1 exercise' : `${n} exercises`);
  const again = (items: string[]) => () => { changes.picks = [...new Set([...items, ...changes.picks])]; };
  function add() {
    if (!active) return;
    const items = $state.snapshot(changes.picks), fresh = items.filter((id) => !active.items.includes(id)).length;
    changes.change(send, active, () => ({ do: 'add', items }), `${many(fresh)} added to "${active.title}"${fresh < items.length ? `, ${items.length - fresh} already there` : ''}.`, again(items));
    changes.picks = [];
  }
  function start() {
    const items = $state.snapshot(changes.picks);
    changes.change(send, null, () => ({ do: 'create', title: '', items, active: true }), `A new session with ${many(items.length)} is active now. Name it on the Focus page.`, again(items));
    changes.picks = [];
  }
</script>

{#if count || changes.isBusy || changes.note || changes.problem}
  <div class="bar" role="group" aria-label="Picked exercises">
    {#if changes.problem}<span role="alert">{changes.problem}</span>{/if}
    {#if count}
      <span>{many(count)} picked</span>
      {#if active}<button class="button main" title={active.title} onclick={add}>Add to "{active.title}"</button>{/if}
      <button class={['button', !active && 'main']} onclick={start}>Start a new session</button>
      <button class="button" onclick={() => { changes.picks = []; }}>Clear picks</button>
    {:else}<span>{changes.isLate ? 'The last change has no answer yet.' : changes.isBusy ? 'Saving...' : changes.note}</span>{/if}
    {#if changes.isLate}<button class="button" onclick={() => changes.stopWaiting()}>Stop waiting</button>{/if}
    {#if !count && !changes.isBusy}<button class="button" onclick={() => { changes.note = changes.problem = ''; }}>Close</button>{/if}
  </div>
{/if}

<style>
  .bar { position: sticky; bottom: 0; z-index: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 8px 12px; border-top: 1px solid var(--line); background: var(--bg); }
  span { overflow-wrap: anywhere; }
  button { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
