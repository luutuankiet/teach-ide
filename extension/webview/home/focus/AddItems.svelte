<!-- Finds an exercise by its title or topic and puts it at the end of the session. -->
<script lang="ts">
  import type { HomeExercise } from '../../../src/home/data';
  import type { FromHome } from '../../../src/home/messages';
  import { changes } from './changes.svelte';
  import type { FocusSession } from './sessions';
  let { session, exercises, send }: { session: FocusSession; exercises: Map<string, HomeExercise>; send: (message: FromHome) => void } = $props();

  const MOST = 6;
  let text = $state(''), field = $state<HTMLElement>();
  const found = $derived.by(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return [...exercises].filter(([id, { title, topic }]) => !session.items.includes(id) && words.every((word) => `${title} ${topic}`.toLowerCase().includes(word)));
  });
  function add(id: string, title: string) {
    changes.change(send, session, () => ({ do: 'add', items: [id] }), `"${title}" was added.`);
    field?.focus();
  }
</script>

<input type="text" class="field" aria-label="Add an exercise by title or topic" placeholder="Add an exercise: type its title or topic" bind:value={text} bind:this={field} />
{#if text.trim()}
  <ul>
    {#each found.slice(0, MOST) as [id, { title, topic }] (id)}<li><button class="button" aria-label="Add: {title}" onclick={() => add(id, title)}>Add</button> <span>{title} <small>{topic}</small></span></li>
    {:else}<li>No other exercise has these words.</li>{/each}
    {#if found.length > MOST}<li><small>{found.length - MOST} more. Type more words to find them.</small></li>{/if}
  </ul>
{/if}

<style>
  input { width: min(100%, 320px); }
  ul { margin: 6px 0; padding: 0; list-style: none; }
  li { display: flex; align-items: center; gap: 8px; padding: 2px 0; }
  small { color: var(--dim); font-size: 12px; }
</style>
