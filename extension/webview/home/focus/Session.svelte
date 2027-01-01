<!-- One focus session: its name, what comes next, the exercises in their order, notes, and what can be done with it. -->
<script lang="ts">
  import { tick } from 'svelte';
  import type { HomeExercise } from '../../../src/home/data';
  import type { FromHome } from '../../../src/home/messages';
  import { STATE_NAMES } from '../exercises/list';
  import { itemMenu } from '../shared/item-menu.svelte';
  import AddItems from './AddItems.svelte';
  import { changes, type DraftKind } from './changes.svelte';
  import { itemsOf, moved, nextOf, passedOf, type FocusSession, type SessionItem } from './sessions';
  let { session, exercises, isActive, send }: { session: FocusSession; exercises: Map<string, HomeExercise>; isActive: boolean; send: (message: FromHome) => void } = $props();

  const items = $derived(itemsOf(session, exercises));
  const passed = $derived(passedOf(items));
  const next = $derived(nextOf(items));
  const finished = $derived(items.some(({ exercise }) => exercise?.coreState === 'marked') ? 'passed or marked done' : 'passed');
  const away = $derived(items.filter(({ exercise }) => !exercise).length);
  const title = $derived(changes.drafts[`title|${session.id}`]);
  const notes = $derived(changes.drafts[`notes|${session.id}`]);
  const isAsking = $derived(changes.deleting?.id === session.id);
  let list = $state<HTMLElement>(), keep = $state<HTMLElement>(), remove = $state<HTMLElement>();

  const nameOf = ({ id, exercise }: SessionItem) => exercise?.title ?? id;
  const open = ({ exercise }: SessionItem) => { if (exercise) send({ type: 'exercise', action: 'open', dir: exercise.dir }); };
  const act = (what: 'activate' | 'leave' | 'finish' | 'reopen', done: string) => changes.change(send, session, () => ({ do: what }), done);

  // A moved or removed row loses the keyboard. It goes back to the same button, or to the row that took the place.
  let back: { id: string; at: number; button: string } | null = null;
  $effect(() => {
    void session.items;
    const was = back, { isBusy } = changes;
    if (was) void tick().then(() => {
      // Kept while more changes are on their way: each of them can move the row again.
      if (!isBusy && back === was) back = null;
      if (document.activeElement !== document.body) return;
      const rows = [...list?.querySelectorAll<HTMLElement>('li') ?? []];
      const row = rows.find(({ dataset }) => dataset.item === was.id) ?? rows[Math.min(was.at, rows.length - 1)];
      row?.querySelector<HTMLElement>(`[data-do="${was.button}"]`)?.focus();
    });
  });
  const remember = (id: string, button: string) => { back = { id, at: session.items.indexOf(id), button }; };

  function move(id: string, by: number, button: string) {
    remember(id, button);
    changes.change(send, session, (now) => ({ do: 'order', items: moved(now.items, id, by) }));
  }
  function take(item: SessionItem) {
    remember(item.id, 'remove');
    changes.change(send, session, () => ({ do: 'remove', items: [item.id] }), `"${nameOf(item)}" was removed from the session.`);
  }
  const menuItem = (item: SessionItem) => ({ id: item.id, title: nameOf(item), exercise: item.exercise ?? null, from: 'page' as const, send });
  function onKey(event: KeyboardEvent, item: SessionItem) {
    const { id } = item;
    if (itemMenu.onKey(event, menuItem(item), event.currentTarget as HTMLElement)) return;
    const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!by || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    move(id, by, (event.target as HTMLElement).dataset.do ?? 'up');
  }
  function onTitleKey(event: KeyboardEvent) {
    if (event.key === 'Enter') changes.save(send, 'title', session.id);
    if (event.key === 'Escape') changes.drop('title', session.id);
  }
  async function ask() { changes.deleting = session; await tick(); keep?.focus(); }
  async function stay() { changes.deleting = null; await tick(); remove?.focus(); }
</script>

{#snippet conflict(kind: DraftKind, now: string)}
  <div class="conflict">
    <p>Your text is not saved. {kind === 'title' ? 'The name' : 'The notes'} in the file now:</p>
    <blockquote>{now || '(empty)'}</blockquote>
    <div class="choices">
      <button class="button main" onclick={() => changes.replace(send, kind, session)}>Save my text instead</button>
      <button class="button" onclick={() => { changes.problem = ''; changes.drop(kind, session.id); }}>Use the text from the file</button>
    </div>
  </div>
{/snippet}

<div class="session">
  <input type="text" class="field title" aria-label="Name of the session" maxlength="300" value={title?.text ?? session.title}
    oninput={(event) => changes.typed(send, 'title', session, event.currentTarget.value)} onchange={() => changes.save(send, 'title', session.id)} onkeydown={onTitleKey} />
  {#if title && !title.text.trim()}<p class="dim">The name cannot be empty.</p>{/if}
  {#if title?.problem}{@render conflict('title', session.title)}{/if}
  {#if session.purpose}<p>{session.purpose}</p>{/if}

  <div class="progress">
    <progress max={items.length || 1} value={passed} aria-label="Passed exercises"></progress>
    <span class="dim">{passed} of {items.length} passed{away ? `, ${away} not on this computer` : ''}</span>
  </div>
  {#if session.endedAt === null}
    {#if next}<p class="next"><span>Next: <strong>{nameOf(next)}</strong></span> <button class={['button', isActive && 'main']} onclick={() => open(next)}>Open next</button></p>
    {:else if items.length}<p>{away ? `Every exercise on this computer is ${finished}.` : `Every exercise is ${finished}. You can finish this session.`}</p>{/if}
  {/if}

  <ol bind:this={list}>
    {#each items as item, n (item.id)}
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <li data-item={item.id} class={[item === next && 'here']} onkeydown={(event) => onKey(event, item)} oncontextmenu={(event) => itemMenu.onContext(event, menuItem(item))}>
        <span class="what">
          {#if item.exercise}<button class="link" data-do="open" onclick={() => open(item)}>{item.exercise.title}</button>{:else}<button class="link id" data-do="open" aria-haspopup="menu" title={item.id} onclick={(event) => itemMenu.showUnder(menuItem(item), event.currentTarget)}>{item.id}</button>{/if}
          <span class="state {item.exercise?.coreState ?? ''}">{item.exercise ? STATE_NAMES[item.exercise.coreState] : 'not on this computer'}</span>
        </span>
        <span class="tools">
          <button data-do="up" title="Move up (Alt+Up)" aria-label="Move up: {nameOf(item)}" aria-disabled={n === 0} onclick={() => n && move(item.id, -1, 'up')}>↑</button>
          <button data-do="down" title="Move down (Alt+Down)" aria-label="Move down: {nameOf(item)}" aria-disabled={n === items.length - 1} onclick={() => n < items.length - 1 && move(item.id, 1, 'down')}>↓</button>
          <button data-do="remove" aria-label="Remove from the session: {nameOf(item)}" onclick={() => take(item)}>Remove</button>
        </span>
      </li>
    {:else}<li class="none">No exercises in this session yet.</li>{/each}
  </ol>
  <AddItems {session} {exercises} {send} />

  <label>Notes
    <textarea class="field" rows="3" maxlength="20000" value={notes?.text ?? session.notes}
      oninput={(event) => changes.typed(send, 'notes', session, event.currentTarget.value)} onblur={() => changes.save(send, 'notes', session.id)}></textarea>
  </label>
  {#if notes?.problem}{@render conflict('notes', session.notes)}{/if}

  {#if isAsking}
    <div class="conflict" role="group" aria-label="Delete this session?">
      <p>Delete "{session.title}" with its notes? The exercises and their results stay.</p>
      <div class="choices">
        <button class="button" onclick={() => { changes.change(send, changes.deleting, () => ({ do: 'delete' }), 'The session was deleted.'); changes.deleting = null; }}>Delete</button>
        <button class="button" bind:this={keep} onclick={stay}>Keep it</button>
      </div>
    </div>
  {:else}
    <div class="actions">
      {#if session.endedAt !== null}<button class="button" onclick={() => act('reopen', 'The session is open again, and active.')}>Reopen</button>
      {:else}
        {#if isActive}<button class="button" onclick={() => act('leave', 'The session was put aside. It is still open.')}>Put aside</button>
        {:else}<button class="button" onclick={() => act('activate', `"${session.title}" is active now.`)}>Make active</button>{/if}
        <button class="button" onclick={() => act('finish', 'The session is finished.')}>Finish</button>
      {/if}
      <button class="button" bind:this={remove} onclick={ask}>Delete...</button>
    </div>
  {/if}
</div>

<style>
  p { margin: 6px 0; }
  .session .field.title { width: 100%; font-size: 14px; font-weight: 600; }
  .dim { color: var(--dim); font-size: 12px; }
  .progress { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin: 8px 0; }
  progress { flex: 0 1 220px; height: 6px; appearance: none; border: 1px solid var(--line); background: var(--bg); }
  progress::-webkit-progress-bar { background: var(--bg); }
  progress::-webkit-progress-value { background: var(--accent); }
  .next { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
  ol { margin: 8px 0; padding: 0; list-style: none; }
  li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 10px; padding: 2px 6px; border-left: 2px solid transparent; }
  li:hover, li:focus-within { background: var(--vscode-list-hoverBackground); }
  li.here { border-left-color: var(--accent); }
  .none { color: var(--dim); }
  .what { flex: 1 1 200px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 10px; min-width: 0; }
  .id { font-family: var(--vscode-editor-font-family, monospace); font-size: 12px; }
  .state { color: var(--dim); font-size: 12px; }
  .passed { color: var(--accent); }
  .link, .tools button { padding: 3px 6px; border: 0; background: none; color: var(--dim); font: inherit; font-size: 12px; cursor: pointer; }
  .link { padding: 3px 0; color: var(--fg); font-size: 13px; text-align: left; overflow-wrap: anywhere; }
  .link:hover, .tools button:hover { color: var(--fg); text-decoration: underline; }
  .tools { white-space: nowrap; }
  .tools [aria-disabled='true'] { opacity: .4; cursor: default; }
  label { display: block; margin-top: 10px; color: var(--dim); font-size: 12px; }
  textarea { display: block; width: 100%; margin-top: 2px; resize: vertical; }
  .conflict { margin: 8px 0; padding: 4px 10px 8px; border: 1px solid var(--line); border-left: 3px solid var(--warm); }
  .choices { display: flex; flex-wrap: wrap; gap: 6px; }
  blockquote { max-height: 160px; margin: 6px 0; padding-left: 10px; border-left: 2px solid var(--line); overflow: auto; white-space: pre-wrap; }
  .actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
</style>
