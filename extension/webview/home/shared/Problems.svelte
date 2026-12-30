<!-- One line that opens to the files that could not be read. -->
<script lang="ts">
  import type { HomeProblem } from '../../../src/home/data';
  let { problems }: { problems: HomeProblem[] } = $props();
</script>

{#if problems.length}
  <details>
    <summary>{problems.length === 1 ? '1 problem' : `${problems.length} problems`} with your files. The rest is shown.</summary>
    <ul>{#each problems as { message }}<li>{message}</li>{/each}</ul>
  </details>
{/if}

<style>
  details { padding: 4px 12px; border-bottom: 1px solid var(--line); color: var(--dim); font-size: 12px; }
  summary { cursor: pointer; }
  ul { max-height: 30vh; margin: 4px 0; padding-left: 20px; overflow: auto; color: var(--fg); }
  li { overflow-wrap: anywhere; }
</style>
