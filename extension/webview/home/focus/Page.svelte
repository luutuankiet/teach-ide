<!-- The focus sessions: the active one on top, then the other open ones, then the finished ones. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { PageProps } from '../page-props';
  import { changes } from './changes.svelte';
  import Session from './Session.svelte';
  import { exercisesById, itemsOf, leftOut, passedOf, sessionsOf, type FocusSession } from './sessions';
  let { data, view, setView, send }: PageProps = $props();

  untrack(() => changes.restore(view.drafts));
  let title = $state('');
  const exercises = $derived(exercisesById(data));
  const sessions = $derived(sessionsOf(data));
  const missing = $derived(leftOut(data));
  const isEmpty = $derived(!Object.keys(data.focus.sessions).length);

  $effect(() => { const all = data.focus.sessions as Record<string, FocusSession>; untrack(() => changes.settle(all)); });

  let isFirst = true;
  $effect(() => {
    const now = { drafts: $state.snapshot(changes.drafts) };
    if (isFirst) isFirst = false; else untrack(() => setView(now));
  });

  function create(event: SubmitEvent) {
    event.preventDefault();
    const name = title.trim(), active = !sessions.active;
    changes.change(send, null, () => ({ do: 'create', title: name, items: [], active }), `"${name || 'Focus session'}" was made.`, () => { title ||= name; });
    title = '';
  }
  // A text that was typed for a session that somebody deleted since: the reader can still copy it.
  const lost = $derived(Object.entries(changes.drafts).filter(([, { base, problem }]) => problem && !data.focus.sessions[base.id]));
</script>

{#snippet folded(session: FocusSession)}
  <details class="one" data-session={session.id}>
    <summary><span class="name">{session.title}</span> <span class="dim">{passedOf(itemsOf(session, exercises))} of {session.items.length} passed</span></summary>
    <Session {session} {exercises} {send} isActive={false} />
  </details>
{/snippet}

<div class="page">
  <h2>Focus</h2>
  {#if missing}<p class="notice">{missing}</p>{/if}
  {#if changes.problem}<p class="notice problem" role="alert">{changes.problem}</p>{/if}
  <p class="dim status" role="status">{changes.isLate ? 'The last change has no answer yet.' : changes.isBusy ? 'Saving...' : changes.note}</p>
  {#if changes.isLate}<button class="button late" onclick={() => changes.stopWaiting()}>Stop waiting</button>{/if}
  {#each lost as [key, { base, text }] (key)}
    <div class="notice"><p>"{base.title}" is gone. This is what you typed:</p><pre>{text}</pre>
      <button class="button" onclick={() => { delete changes.drafts[key]; }}>Throw it away</button></div>
  {/each}

  {#if sessions.active}
    {#key sessions.active.id}<section aria-label="Active session" data-session={sessions.active.id}><Session session={sessions.active} {exercises} {send} isActive /></section>{/key}
  {:else if isEmpty}
    <p>A focus session is a small set of exercises you want to finish next. Name one here, or pick exercises on the Exercises page.</p>
  {:else}<p>No session is active. Open one below and make it active.</p>{/if}

  <form onsubmit={create}>
    <input type="text" class="field" aria-label="Name of a new session" placeholder="Name of a new session" maxlength="300" bind:value={title} />
    <button class={['button', isEmpty && 'main']}>New session</button>
  </form>

  {#if sessions.open.length}<h3>Other open sessions</h3>{#each sessions.open as session (session.id)}{@render folded(session)}{/each}{/if}
  {#if sessions.finished.length}
    <details><summary><h3>Finished ({sessions.finished.length})</h3></summary>{#each sessions.finished as session (session.id)}{@render folded(session)}{/each}</details>
  {/if}
</div>

<style>
  .page { max-width: 860px; padding: 4px 16px 24px; line-height: 1.5; overflow-wrap: anywhere; }
  h2 { margin: 12px 0 0; font-size: 16px; font-weight: 600; }
  h3 { display: inline-block; margin: 16px 0 4px; font-size: 13px; font-weight: 600; }
  p { margin: 6px 0; }
  .dim { color: var(--dim); font-size: 12px; }
  .status { min-height: 18px; margin: 2px 0; }
  .late { margin: 2px 0 10px; }
  .notice { margin: 8px 0; padding: 6px 10px; border: 1px solid var(--line); border-left: 3px solid var(--warm); }
  .problem { border-left-color: var(--vscode-errorForeground); }
  pre { max-height: 200px; overflow: auto; white-space: pre-wrap; font: inherit; }
  section { padding: 10px 12px; border: 1px solid var(--line); border-left: 3px solid var(--accent); border-radius: 3px; }
  form { display: flex; flex-wrap: wrap; gap: 6px; margin: 14px 0 0; }
  form input { flex: 0 1 280px; }
  .page :global(.field) { box-sizing: border-box; min-width: 0; padding: 4px 6px; border: 1px solid var(--vscode-input-border, var(--edge)); border-radius: 2px; color: var(--vscode-input-foreground); background: var(--vscode-input-background); font: inherit; }
  .page :global(.field::placeholder) { color: var(--vscode-input-placeholderForeground, var(--dim)); opacity: 1; }
  summary { padding: 4px 0; cursor: pointer; }
  .name { margin-right: 6px; }
  .one { margin: 0 0 4px 4px; }
  .one[open] { padding-bottom: 10px; border-bottom: 1px solid var(--line); }
  .one > :global(.session) { padding: 4px 0 0 14px; }
</style>
