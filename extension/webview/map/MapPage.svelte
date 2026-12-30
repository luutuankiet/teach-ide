<script lang="ts">
  // Keeps what the canvas does not: the picked exercises, pins, open branches and the selected item.
  import MapCanvas from '../../src/lib/web/src/components/server/learn/MapCanvas.svelte';
  import { buildLearningGraph, type LearningGraphInput } from '../../src/lib/web/src/lib/learning-graph';
  import type { Pin } from '../../src/lib/web/src/lib/map-types';
  import type { FromMap, ToMap } from '../map-messages';
  import type { PickChange } from './picks';

  let { send }: { send: (message: FromMap) => void } = $props();
  let input = $state.raw<LearningGraphInput | null>(null);
  let pins = $state.raw<Record<string, Pin>>({});
  let picked = $state.raw<ReadonlySet<string>>(new Set());
  let opened = $state.raw<string[]>([]), closed = $state.raw<string[]>([]);
  let pages = $state.raw<Record<string, number>>({});
  let selected = $state<string | null>(null);
  let selecting = $state(false), legendOpen = $state(false);
  let said = $state('');

  const graph = $derived(input && buildLearningGraph(input));
  const finished = $derived(new Set(graph?.nodes.filter((n) => n.kind === 'exercise'
    && (n.state === 'done' || n.archived || graph.upward(n.id).some((up) => graph.node(up)?.progress === 'skip'))).map((n) => n.id)));

  export function receive(message: ToMap) {
    if (message.input) input = message.input;
    if (message.pins) pins = message.pins;
    if (message.picked) picked = new Set(message.picked);
    if (message.opened) opened = message.opened;
    selecting = message.selecting ?? selecting;
    legendOpen = message.legendOpen ?? legendOpen;
  }
  function select(id: string | null) { selected = id; send({ selected: id }); }
  function pin(to: Record<string, Pin>) { pins = to; send({ pins: to }); }
  function fold(id: string, open: boolean) {
    opened = open ? [...opened, id] : opened.filter((one) => one !== id);
    closed = open ? closed.filter((one) => one !== id) : [...closed, id];
  }
  function pick({ add, remove, said: why = '' }: PickChange) {
    said = why;
    if (!add.length && !remove.length) return;
    const gone = new Set(remove);
    picked = new Set([...picked, ...add].filter((id) => !gone.has(id)));
    send({ picked: [...picked] });
  }
</script>

{#if graph}
  <MapCanvas {graph} {pins} {picked} {finished} {opened} {closed} {pages} {selected} {selecting} {legendOpen} picking
    onselect={select} onpins={pin} onfold={fold} onpicks={pick}
    onmore={(id) => (pages = { ...pages, [id]: (pages[id] ?? 0) + 1 })}
    onlegend={(open) => { legendOpen = open; send({ legendOpen: open }); }} />
{:else}<p>Loading the map...</p>{/if}
<p class="said" role="status">{said}</p>

<style>
  p { margin: 0; padding: 12px; }
  .said { position: fixed; right: 8px; bottom: 8px; padding: 4px 8px; background: var(--bg); }
  .said:empty { display: none; }
</style>
