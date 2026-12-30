<script lang="ts">
  // The learning map. Keeps what the canvas does not: the picked exercises, pins, open branches and the selected item.
  import MapCanvas from '../../../src/lib/web/src/components/server/learn/MapCanvas.svelte';
  import { buildLearningGraph } from '../../../src/lib/web/src/lib/learning-graph';
  import type { Pin } from '../../../src/lib/web/src/lib/map-types';
  import type { PageProps } from '../page-props';
  import NoExercises from '../shared/NoExercises.svelte';
  import type { PickChange } from './picks';

  let { data, view, setView, send }: PageProps = $props();
  const ids = (value: unknown): string[] => (Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []);
  // svelte-ignore state_referenced_locally
  const start = view;
  let picked = $state.raw<ReadonlySet<string>>(new Set(ids(start.picked)));
  let opened = $state.raw(ids(start.opened)), closed = $state.raw(ids(start.closed));
  let selected = $state(typeof start.selected === 'string' ? start.selected : null);
  let legendOpen = $state(start.legendOpen === true);
  let pages = $state.raw<Record<string, number>>({});
  let said = $state('');

  const graph = $derived(buildLearningGraph(data));
  const finished = $derived(new Set(graph.nodes.filter((n) => n.kind === 'exercise'
    && (n.state === 'done' || n.archived || graph.upward(n.id).some((up) => graph.node(up)?.progress === 'skip'))).map((n) => n.id)));
  // Compared as text, so that other new data does not undo a move that is not in the file yet.
  const savedPins = $derived(JSON.stringify(data.mapState?.pins ?? {}));
  let pins = $derived<Record<string, Pin>>(JSON.parse(savedPins));

  const keep = () => setView({ picked: [...picked], opened, closed, selected, legendOpen });
  function select(id: string | null) { selected = id; keep(); }
  function pin(to: Record<string, Pin>) { pins = to; send({ type: 'save', save: { pins: to } }); }
  function fold(id: string, open: boolean) {
    opened = open ? [...opened, id] : opened.filter((one) => one !== id);
    closed = open ? closed.filter((one) => one !== id) : [...closed, id];
    keep();
  }
  function pick({ add, remove, said: why = '' }: PickChange) {
    said = why;
    if (!add.length && !remove.length) return;
    const gone = new Set(remove);
    picked = new Set([...picked, ...add].filter((id) => !gone.has(id)));
    keep();
  }
</script>

{#if graph.nodes.length}
  <MapCanvas {graph} {pins} {picked} {finished} {opened} {closed} {pages} {selected} {legendOpen} selecting={false} picking
    onselect={select} onpins={pin} onfold={fold} onpicks={pick}
    onmore={(id) => (pages = { ...pages, [id]: (pages[id] ?? 0) + 1 })}
    onlegend={(open) => { legendOpen = open; keep(); }} />
{:else}<div class="text"><NoExercises {send} /></div>{/if}
<p class="said" role="status">{said}</p>

<style>
  .said { position: fixed; right: 8px; bottom: 8px; margin: 0; padding: 4px 8px; background: var(--bg); }
  .said:empty { display: none; }
</style>
