<!-- Keyword search over everything in the home. The editor side finds and orders; this draws. -->
<script lang="ts">
  import { MAX_QUERY, type Found, type FromHome, type Hit, type Target } from '../../../src/home/messages';
  import type { HomeExercise } from '../../../src/home/data';
  import { roadmapNodeId } from '../../../src/lib/web/src/lib/learning-graph';
  import { itemIdOf } from '../focus/sessions';
  import { itemMenu, type MenuItem } from '../shared/item-menu.svelte';
  import { KINDS, STATES, parts } from './words';

  let { send, go, exercises }: { send: (message: FromHome) => void; go: (target: Target) => void; exercises: HomeExercise[] } = $props();
  const WAIT = 80; // ms after the last key
  let query = $state(''), isOpen = $state(false), isFailed = $state(false), at = $state(0);
  let found = $state.raw<Found | null>(null);
  let field: HTMLInputElement, box: HTMLElement;
  let asked = 0, isNew = false, timer: ReturnType<typeof setTimeout> | undefined;

  const hits = $derived(found?.hits ?? []);
  const isShown = $derived(isOpen && query.trim() !== '' && (found !== null || isFailed));
  const status = $derived(!isShown ? '' : isFailed ? 'The search failed. Try again.' : !hits.length ? 'Nothing found. Try fewer or other words.'
    : `${found!.total > hits.length ? `Best ${hits.length} of ${found!.total}` : hits.length} result${found!.total === 1 ? '' : 's'}${found!.isNamed ? '. Best match first' : found!.isExact ? '. Contains all these words' : '. No exact match, closest results first'}`);

  /** The answer to an older question is not used. */
  export function receive(id: number, answer: Found | null) {
    if (id !== asked) return;
    const old = isNew ? undefined : hits[at];
    found = answer; isFailed = !answer; isNew = false;
    at = Math.max(0, hits.findIndex(({ kind, id }) => kind === old?.kind && id === old.id));
  }
  /** New data came: ask once more for the same words. A question that still waits for the last key asks by itself. */
  export function again() { if (query.trim() && !timer) ask(++asked); }
  function ask(id: number) { timer = undefined; send({ type: 'search', id, query: query.slice(0, MAX_QUERY) }); }
  function typed() {
    clearTimeout(timer);
    timer = undefined;
    isNew = true;
    const id = ++asked;
    isOpen = true;
    if (!query.trim()) { found = null; isFailed = false; return; }
    timer = setTimeout(() => ask(id), WAIT);
  }
  function choose(hit: Hit | undefined, isReveal = false) {
    if (!hit) return;
    isOpen = false;
    if (hit.kind === 'exercise') send({ type: 'exercise', action: isReveal ? 'reveal' : 'open', dir: hit.id });
    else go({ kind: hit.kind, id: hit.id });
  }
  /** The words and the results are still here: only the list was closed. */
  export function reopen() { isOpen = true; field.focus(); }
  /** Every result has a menu. Without one the editor opens its own, which takes the focus and so closes the results. */
  function menuItem(hit: Hit | undefined): MenuItem | undefined {
    if (!hit) return;
    const shared = { title: hit.title, from: 'search' as const, send, onLeave: () => { isOpen = false; } };
    if (hit.kind !== 'exercise') return { ...shared, id: hit.kind === 'roadmap' ? roadmapNodeId(hit.id) : hit.id, exercise: null, open: () => choose(hit) };
    const exercise = exercises.find(({ dir }) => dir === hit.id);
    return exercise && { ...shared, id: itemIdOf(exercise), exercise };
  }
  function onContext(event: MouseEvent, n: number) {
    const item = menuItem(hits[n]);
    if (item) { at = n; itemMenu.onContext(event, item); }
  }
  function move(to: number) {
    at = (to + hits.length) % hits.length;
    box.querySelectorAll('[role=option]')[at]?.scrollIntoView({ block: 'nearest' });
  }
  function key(event: KeyboardEvent) {
    if (event.isComposing) return;
    const item = isShown && menuItem(hits[at]);
    if (item && itemMenu.onKey(event, item, box.querySelectorAll<HTMLElement>('[role=option]')[at])) return;
    if (event.key === 'Escape') { if (isShown) isOpen = false; else { query = ''; typed(); } }
    else if (event.key === 'Enter' && isShown) choose(hits[at], event.shiftKey);
    else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && hits.length) {
      if (isShown) move(at + (event.key === 'ArrowDown' ? 1 : -1)); else isOpen = true;
    } else return;
    event.preventDefault();
  }
  function slash(event: KeyboardEvent) {
    const from = event.target as HTMLElement;
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    if (from.isContentEditable || from.closest?.('input, textarea, select')) return;
    event.preventDefault();
    field.focus();
    field.select();
  }
</script>

<svelte:window onkeydown={slash} />
<div class="search" role="search" onfocusout={(e) => { if (!itemMenu.open && !e.currentTarget.contains(e.relatedTarget as Node)) isOpen = false; }}>
  <input type="search" role="combobox" placeholder="Search ( / )" aria-label="Search exercises, roadmaps and skills" maxlength={MAX_QUERY} autocomplete="off" spellcheck="false"
    aria-autocomplete="list" aria-haspopup="listbox" aria-controls="search-results" aria-expanded={isShown} aria-activedescendant={isShown && hits.length ? `search-${at}` : undefined}
    bind:this={field} bind:value={query} oninput={typed} onkeydown={key} onfocus={() => (isOpen = true)}>
  <!-- A click on the box must not take the focus from the field. -->
  <div class="box" class:shown={isShown} bind:this={box} role="presentation" onmousedown={(e) => e.preventDefault()}>
    <p class="status" role="status">{#if isShown && found?.noSuchName}No exercise is named "{found.noSuchName}". If an agent suggested it, it may not be made yet.<br>{/if}{status}</p>
    <ul id="search-results" role="listbox" aria-label="Search results">
      {#if isShown}{#each hits as hit, n (`${hit.kind} ${hit.id}`)}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li id={`search-${n}`} role="option" aria-selected={n === at} onclick={(e) => choose(hit, e.shiftKey)} oncontextmenu={(e) => onContext(e, n)}>
          <span class="top"><b>{@render marked(hit.title, hit.marks)}</b>
            <span class="kind">{KINDS[hit.kind]}{hit.state ? `, ${STATES[hit.state] ?? hit.state}` : ''}</span>
            {#if hit.kind === 'exercise'}<button class="button" tabindex="-1" aria-hidden="true" onclick={(e) => { e.stopPropagation(); choose(hit, true); }}>Show in list</button>{/if}</span>
          {#if hit.place}<span class="place">{@render marked(hit.place, hit.marks)}</span>{/if}
          {#if hit.folder}<span class="place">Folder: {hit.folder}</span>{/if}
          {#if hit.line}<span class="line">{@render marked(hit.line, hit.marks)}</span>{/if}
        </li>
      {/each}{/if}
    </ul>
    {#if hits.length}<p class="keys">Enter opens. Shift+Enter shows an exercise in the list.</p>{/if}
  </div>
</div>

{#snippet marked(text: string, marks: string[])}{#each parts(text, marks) as part}{#if part.isMark}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}{/snippet}

<style>
  .search { flex: 0 1 190px; min-width: 110px; }
  input { box-sizing: border-box; width: 100%; padding: 4px 6px; border: 1px solid var(--vscode-input-border, var(--line)); border-radius: 2px;
    background: var(--vscode-input-background); color: var(--vscode-input-foreground); font: inherit; }
  .box { display: none; position: absolute; z-index: 20; top: 100%; right: 12px; box-sizing: border-box; width: min(500px, calc(100vw - 24px)); max-height: 70vh; flex-direction: column;
    border: 1px solid var(--line); border-radius: 3px; background: var(--vscode-editorWidget-background, var(--bg)); box-shadow: 0 4px 14px var(--vscode-widget-shadow, transparent); }
  .box.shown { display: flex; }
  p { margin: 0; padding: 6px 10px; color: var(--dim); font-size: 12px; }
  ul { min-height: 0; margin: 0; padding: 0; overflow: auto; list-style: none; }
  li { padding: 6px 10px; border-top: 1px solid var(--line); cursor: pointer; overflow-wrap: anywhere; }
  li:hover { background: var(--vscode-list-hoverBackground); }
  li[aria-selected=true] { outline: 1px solid var(--vscode-focusBorder); outline-offset: -1px; background: var(--vscode-list-hoverBackground); }
  .top { display: flex; align-items: baseline; gap: 8px; }
  b { flex: 1; font-weight: 600; }
  .kind, .place, .line { color: var(--dim); font-size: 12px; }
  .kind { flex: none; }
  .place, .line { display: block; margin-top: 2px; }
  .top .button { flex: none; padding: 0 6px; font-size: 12px; }
  mark { background: var(--vscode-editor-findMatchHighlightBackground, transparent); color: inherit; font-weight: 600; text-decoration: underline; }
  .keys { border-top: 1px solid var(--line); }
</style>
