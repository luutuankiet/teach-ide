<!-- The skill map as groups with skills, their states and counts. Read only. -->
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { PageProps } from '../page-props';
  import { showItem, targetOf } from '../shared/target';
  import Outline from '../roadmaps/Outline.svelte';
  import StepDetail from '../roadmaps/StepDetail.svelte';
  import { stepsOf, treeOf, type Step } from '../roadmaps/steps';

  let { data, view, setView, send }: PageProps = $props();
  // svelte-ignore state_referenced_locally
  let open = $state(typeof view.open === 'string' ? view.open : null);
  let width = $state(1000);
  let box: HTMLElement;
  // svelte-ignore state_referenced_locally
  const start = view;
  onMount(() => {
    if (start.target === undefined) return;
    const id = targetOf(start)?.id;
    const isMap = id === data.skillMap?.id, isStep = steps.some((one) => one.id === id);
    show(isStep ? id! : isMap ? null : open);
    if (isStep || isMap) void tick().then(() => showItem(box, id!, isStep));
  });
  const narrow = $derived(width < 700);
  const steps = $derived(data.skillMap ? stepsOf(data.skillMap, data.skillCounts) : []);
  const step = $derived(steps.find(({ id }) => id === open));
  const skills = $derived(Object.values(data.skillCounts).filter(({ isGroup }) => !isGroup));
  const show = (id: string | null) => { open = id; setView({ open }); };
  const toggle = (id: string) => show(open === id ? null : id);
  function counts({ id }: Step) {
    const { passed = 0, trying = 0, made = 0 } = data.skillCounts[id] ?? {};
    const parts = [[passed, 'passed'], [trying, 'in progress'], [made, 'not started']].flatMap(([n, what]) => (n ? `${n} ${what}` : []));
    return parts.length ? `, exercises: ${parts.join(', ')}` : '';
  }
</script>

{#snippet detail()}
  {#if step}<StepDetail {step} {steps} roadmap={null} exercises={data.exercises} {send} onopen={show} onclose={() => show(null)} />{/if}
{/snippet}

<div class="page" bind:this={box} bind:clientWidth={width}>
  <h2 tabindex="-1" data-id={data.skillMap?.id}>Skills</h2>
  {#if steps.length}
    <p>{skills.filter(({ passed }) => passed).length} of {skills.length} skills have a passed exercise.
      {#if data.skillSource === 'starter'}This is the skill map that comes with teach-ide.{/if}</p>
    <div class="split">
      <div class="steps"><Outline tree={treeOf(steps)} {open} onopen={toggle} note={counts} detail={narrow ? detail : undefined} /></div>
      {#if step && !narrow}<aside>{@render detail()}</aside>{/if}
    </div>
  {:else}<p>There is no skill map to show.</p>{/if}
</div>

<style>
  .page { padding: 4px 16px 16px; line-height: 1.5; overflow-wrap: anywhere; }
  h2 { font-size: 16px; font-weight: 600; }
  .split { display: flex; align-items: start; gap: 16px; }
  .steps { flex: 1 1 0; min-width: 0; }
  aside { position: sticky; top: 8px; flex: 0 0 300px; max-height: 85vh; overflow: auto; }
</style>
