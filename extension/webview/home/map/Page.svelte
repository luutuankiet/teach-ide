<script lang="ts">
  import { tick } from 'svelte';
  // The learning map. Keeps what the canvas does not: the picked exercises, moves, open branches and the selected item.
  import MapCanvas from '../../../src/lib/web/src/components/server/learn/MapCanvas.svelte';
  import { buildLearningGraph } from '../../../src/lib/web/src/lib/learning-graph';
  import { hiddenWhenDone, leftTexts, picksInside } from '../../../src/lib/web/src/lib/hide-done';
  import { practiceOf } from '../../../src/lib/web/src/lib/map-practice';
  import type { Pin } from '../../../src/lib/web/src/lib/map-types';
  import type { PageProps } from '../page-props';
  import PickBar from '../focus/PickBar.svelte';
  import { changes } from '../focus/changes.svelte';
  import NoExercises from '../shared/NoExercises.svelte';
  import Card from './Card.svelte';
  import { hereOf, idOf, movesBetween, sessionMarks, unsaved, withMoves, withoutRefused, type Moves } from './marks';
  import type { PickChange } from './picks';

  let { data, view, setView, send }: PageProps = $props();
  const ids = (value: unknown): string[] => (Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []);
  // svelte-ignore state_referenced_locally
  const start = view;
  /** The item that "Show on Map" asks for: shown once, then left out of the view. */
  let asked = typeof start.show === 'string' ? start.show : null;
  let opened = $state.raw(ids(start.opened)), closed = $state.raw(ids(start.closed));
  let selected = $state(typeof start.selected === 'string' ? start.selected : null);
  let legendOpen = $state(start.legendOpen === true);
  let pages = $state.raw<Record<string, number>>({});
  let revealed = $state.raw<string[]>([]);
  let said = $state('');
  let hideDone = $state(start.hideDone === true);
  let showsPractice = $state(start.practice === true);
  let asksReset = $state(false);
  let map = $state<MapCanvas>(), card = $state<Card>(), stage = $state<HTMLElement>();
  type Place = { k: number; x: number; y: number };
  const isPlace = (value: any): value is Place => [value?.k, value?.x, value?.y].every(Number.isFinite) && value.k > 0;
  let place = isPlace(start.place) ? start.place : null;
  let isPlaced = false, placeTimer: ReturnType<typeof setTimeout> | undefined;

  const graph = $derived(buildLearningGraph(data));
  /** The list has other ids than the graph when an exercise was renamed or moved. Picks keep those of the list. */
  const listIds = $derived(new Map([...data.exercises].reverse().map((e) => [graph.resolve(idOf(e)), idOf(e)])));
  const picked = $derived<ReadonlySet<string>>(new Set(changes.picks.map((id) => graph.resolve(id) ?? id).filter((id) => graph.node(id))));
  const finished = $derived(new Set(graph.nodes.filter((n) => n.kind === 'exercise'
    && (n.state === 'done' || n.archived || graph.upward(n.id).some((up) => graph.node(up)?.progress === 'skip'))).map((n) => n.id)));
  // Moves stay on top of what the file says until the file has them, so new data never undoes one.
  let moves = $state.raw<Moves>({});
  const savedPins = $derived(data.mapState?.pins ?? {});
  const pins = $derived(withMoves(savedPins, moves));
  $effect(() => { const rest = unsaved(savedPins, moves); if (Object.keys(rest).length < Object.keys(moves).length) moves = rest; });

  const hidden = $derived(hideDone ? hiddenWhenDone(graph, picked).ids : null);
  const left = $derived(hideDone ? leftTexts(graph) : null);
  const held = $derived(hideDone ? picksInside(graph, picked) : null);
  const session = $derived(sessionMarks(graph, data.focus));
  const here = $derived(hereOf(graph, data.exercises));
  // Guesses count, because this page always draws them.
  const practice = $derived(showsPractice ? practiceOf(graph, data.exercises.map((e) => ({ id: idOf(e), byDay: e.byDay })), true) : null);
  const dirs = $derived(new Map(data.exercises.map((e) => [graph.resolve(idOf(e)), e.dir])));

  const keep = () => setView({ picked: [...changes.picks], opened, closed, selected, legendOpen, hideDone, practice: showsPractice, place });
  function select(id: string | null) { selected = id; keep(); }
  function move(changes: Moves) {
    if (!Object.keys(changes).length) return;
    said = '';
    moves = { ...moves, ...changes };
    send({ type: 'save', save: { pins: changes } });
  }
  function onMessage({ data: message }: MessageEvent) {
    if (message?.type !== 'pinsRefused') return;
    moves = withoutRefused(moves, message.pins);
    said = `The new position was not kept. ${message.message}`;
  }
  /** The first frame goes back to where the reader was. After that the place is kept when the map comes to rest. */
  function onFrame() {
    if (!map?.measured()) return;
    if (!isPlaced) { isPlaced = true; if (asked) { const id = asked; asked = null; return void showItem(id, true); } if (place) return map.returnTo(place); }
    clearTimeout(placeTimer);
    placeTimer = setTimeout(() => {
      const now = map?.view();
      if (now && JSON.stringify(now) !== JSON.stringify(place)) { place = now; keep(); }
    }, 300);
  }
  $effect(() => () => clearTimeout(placeTimer));
  function onKey(e: KeyboardEvent) {
    const isCanvas = e.target instanceof HTMLCanvasElement;
    if (e.key === 'Enter' && isCanvas && selected) { e.preventDefault(); card?.focus(); }
    if (e.key === 'Escape' && !isCanvas) toMap();
  }
  /** The branches around it may be closed, a long branch may not list it, and "Hide done" may hide it. */
  async function showItem(wanted: string, isSelecting = false) {
    const id = graph.resolve(wanted) ?? wanted;
    if (!graph.node(id)) { said = 'Not linked to the Map.'; return; }
    said = '';
    if (hidden?.has(id)) { hideDone = false; said = isSelecting ? 'Hide done was turned off to show this exercise.' : 'Hide done was turned off to show where you are.'; }
    if (isSelecting) selected = id;
    const around = graph.upward(id).slice(1);
    opened = [...new Set([...opened, ...around])];
    closed = closed.filter((id) => !around.includes(id));
    revealed = [id];
    keep();
    await tick();
    map?.framePath(id);
  }
  const showHere = () => { if (here) void showItem(here); };
  const toMap = () => stage?.querySelector('canvas')?.focus();
  function fold(id: string, open: boolean) {
    opened = open ? [...opened, id] : opened.filter((one) => one !== id);
    closed = open ? closed.filter((one) => one !== id) : [...closed, id];
    keep();
  }
  function pick({ add, remove, said: why = '' }: PickChange) {
    said = why;
    if (!add.length && !remove.length) return;
    const gone = new Set(remove);
    const kept = changes.picks.filter((id) => !gone.has(graph.resolve(id) ?? id));
    changes.picks = [...new Set([...kept, ...add.map((id) => listIds.get(id) ?? id)])];
  }
</script>

<svelte:window onmessage={onMessage} />

{#if graph.nodes.length}
  <div class="page">
  <div class="bar">
    <label><input type="checkbox" checked={hideDone} onchange={(e) => { hideDone = e.currentTarget.checked; keep(); }} /> Hide done</label>
    <label><input type="checkbox" checked={showsPractice} onchange={(e) => { showsPractice = e.currentTarget.checked; keep(); }} /> Practice colours</label>
    {#if here}<button type="button" class="button" onclick={showHere}>You are here</button>{/if}
    {#if asksReset}
      <span>Put all moved items back?</span>
      <button type="button" class="button main" onclick={() => { asksReset = false; move(movesBetween(pins, {})); }}>Reset all</button>
      <button type="button" class="button" onclick={() => (asksReset = false)}>Cancel</button>
    {:else if Object.keys(pins).length}
      <button type="button" class="button" onclick={() => (asksReset = true)}>Reset positions</button>
    {/if}
  </div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="stage" bind:this={stage} onkeydown={onKey}>
  <div class="drawing"><MapCanvas bind:this={map} {hidden} {left} {held} {session} {practice} {here} onhere={showHere} {revealed} onframe={onFrame} {graph} {pins} {picked} {finished} {opened} {closed} {pages} {selected} {legendOpen} selecting={false} picking
    onselect={select} onpins={(to) => move(movesBetween(pins, to))} onfold={fold} onpicks={pick}
    onmore={(id) => (pages = { ...pages, [id]: (pages[id] ?? 0) + 1 })}
    onlegend={(open) => { legendOpen = open; keep(); }} />
    <p class="said" role="status">{said}</p></div>
  {#if selected && graph.node(selected)}
    <Card bind:this={card} {graph} id={selected} left={left?.get(selected) ?? null} practice={practice?.get(selected) ?? null} isPinned={selected in pins} dir={dirs.get(selected) ?? null}
      onselect={(id) => { select(id); if (!id) toMap(); }} onreset={() => selected && move({ [selected]: null })}
      onexercise={(action, dir) => send({ type: 'exercise', action, dir })} />
  {/if}
  </div>
  <PickBar {data} {send} />
  </div>
{:else}<div class="text"><NoExercises {send} /></div>{/if}

<style>
  .page { display: flex; flex-direction: column; height: 100%; }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 4px 12px; border-bottom: 1px solid var(--line); }
  .bar label { display: flex; align-items: center; gap: 4px; }
  .stage { flex: 1; display: flex; min-height: 0; }
  .drawing { position: relative; flex: 1; min-width: 0; min-height: 0; }
  @media (max-width: 640px) { .stage { flex-direction: column; } }
  .said { position: absolute; right: 8px; bottom: 8px; box-sizing: border-box; max-width: 50%; margin: 0; padding: 4px 8px; border: 1px solid var(--line); border-radius: 4px; background: var(--bg); }
  /* The legend button has the bottom left corner: with little room the message goes to the top. */
  @media (max-width: 900px) { .said { top: 8px; bottom: auto; left: 8px; max-width: none; } }
  .said:empty { display: none; }
</style>
