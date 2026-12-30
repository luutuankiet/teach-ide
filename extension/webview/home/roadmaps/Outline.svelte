<!-- The steps as nested lists. `note` adds a text to a step, `detail` is drawn right under the open one. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { STATES, type Branch, type Step } from './steps';
  let { tree, open, onopen, note, detail }: {
    tree: Branch[]; open: string | null; onopen: (id: string) => void; note: (step: Step) => string; detail?: Snippet;
  } = $props();
</script>

{#snippet list(branches: Branch[])}
  <ul>
    {#each branches as { step, children } (step.id)}
      <li>
        <button class={{ group: children.length, open: open === step.id }} aria-expanded={open === step.id} data-id={step.id} onclick={() => onopen(step.id)}>
          <span class="mark" aria-hidden="true">{STATES[step.state].mark}</span>
          <span class="title">{step.title}</span>
          <small>{step.state}{note(step)}</small>
        </button>
        {#if open === step.id}{@render detail?.()}{/if}
        {#if children.length}{@render list(children)}{/if}
      </li>
    {/each}
  </ul>
{/snippet}
{@render list(tree)}

<style>
  ul { margin: 0; padding: 0; list-style: none; }
  ul ul { margin-left: 10px; padding-left: 8px; border-left: 1px solid var(--line); }
  button { display: flex; align-items: baseline; gap: 6px; width: 100%; padding: 4px 6px; border: 1px solid transparent; background: none; color: var(--fg); font: inherit; text-align: left; cursor: pointer; }
  button:hover .title { text-decoration: underline; }
  .group .title { font-weight: 600; }
  .open { border-color: var(--accent); }
  .mark { flex: none; width: 14px; text-align: center; }
  .title { min-width: 0; overflow-wrap: anywhere; }
  small { flex: none; margin-left: auto; color: var(--dim); font-size: 12px; }
</style>
