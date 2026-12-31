<!-- One exercise: its state in words and a sign, and what can be done with it. -->
<script lang="ts">
  import type { HomeExercise } from '../../../src/home/data';
  import type { ExerciseAction, FromHome } from '../../../src/home/messages';
  import { changes } from '../focus/changes.svelte';
  import { itemIdOf } from '../focus/sessions';
  import { itemMenu } from '../shared/item-menu.svelte';
  import { STATE_NAMES } from './list';
  let { e, send }: { e: HomeExercise; send: (message: FromHome) => void } = $props();

  const SIGNS = { made: '○', trying: '•', passed: '✓', marked: '✎' };
  const ACTIONS: { action: ExerciseAction; label: string; hint: string }[] = [
    { action: 'check', label: 'Check', hint: 'Check your answer' },
    { action: 'chat', label: 'Chat', hint: 'Chat about this exercise' },
    { action: 'reveal', label: 'Show in tree', hint: 'Show it in the Exercises view of the side bar' },
  ];
  const id = $derived(itemIdOf(e));
  const item = () => ({ id, title: e.title, exercise: e, from: 'page' as const, send });
  const run = (action: ExerciseAction) => send({ type: 'exercise', action, dir: e.dir });
  const isMarked = $derived(e.coreState === 'marked');
  const shortDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<li data-dir={e.dir} oncontextmenu={(event) => itemMenu.onContext(event, item())} onkeydown={(event) => itemMenu.onKey(event, item(), event.currentTarget)}>
  <input type="checkbox" title="Pick it for a focus session" aria-label="Pick: {e.title}" checked={changes.picks.includes(id)} onchange={(event) => changes.setPicked(id, event.currentTarget.checked)} />
  <button class="title" data-stop title="Open {e.name}" onclick={() => run('open')}>{e.title}</button>
  <span class="state {e.coreState}"><span class="sign" aria-hidden="true">{SIGNS[e.coreState]}</span> {STATE_NAMES[e.coreState]}</span>
  <span class="facts">
    {#if e.level}<span class="level">{e.level}</span>{/if}
    <span class="tries">{e.tries === 1 ? '1 try' : `${e.tries} tries`}</span>
    {#if e.last}<time datetime={e.last} title="Last try">{shortDate.format(new Date(e.last))}</time>{/if}
  </span>
  <span class="actions">
    {#each ACTIONS as { action, label, hint } (action)}<button title={hint} aria-label="{label}: {e.title}" onclick={() => run(action)}>{label}</button>{/each}
    {#if e.coreState !== 'passed'}
      <button title={isMarked ? 'Take your mark away' : 'Mark it done without a check. It does not count as passed.'} aria-label="{isMarked ? 'Undo mark' : 'Mark done'}: {e.title}"
        onclick={() => send({ type: 'save', save: { mark: { dir: e.dir, done: !isMarked } } })}>{isMarked ? 'Undo mark' : 'Mark done'}</button>
    {/if}
  </span>
</li>

<style>
  input { position: absolute; left: 8px; margin: 0; }
  li { position: relative; display: grid; grid-template-columns: minmax(120px, 1fr) 118px 220px 270px; align-items: center; gap: 0 10px; min-height: 28px; padding: 0 12px 0 28px; }
  li:hover, li:focus-within { background: var(--vscode-list-hoverBackground); }
  button { padding: 3px 6px; border: 0; background: none; color: var(--dim); font: inherit; font-size: 12px; cursor: pointer; }
  button:hover { color: var(--fg); text-decoration: underline; }
  .title { justify-self: start; max-width: 100%; padding: 4px 2px; color: var(--fg); font-size: 13px; text-align: left; overflow-wrap: anywhere; }
  .state { white-space: nowrap; color: var(--dim); }
  .sign { display: inline-block; width: 14px; font-style: normal; text-align: center; }
  .passed { color: var(--accent); }
  .trying { color: var(--fg); }
  .marked { font-style: italic; }
  .facts { display: grid; grid-template-columns: 54px 52px 1fr; gap: 6px; color: var(--dim); font-size: 12px; white-space: nowrap; }
  .tries { grid-column: 2; }
  .actions { display: flex; white-space: nowrap; }
  @media (max-width: 800px) {
    input { top: 9px; }
    li { grid-template-columns: minmax(0, 1fr) auto; padding: 4px 12px 4px 26px; }
    .facts { display: flex; grid-column: 1 / -1; padding-left: 2px; }
    .actions { grid-column: 1 / -1; flex-wrap: wrap; margin-left: -4px; }
  }
</style>
