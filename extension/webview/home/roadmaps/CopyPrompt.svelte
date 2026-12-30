<!-- Copies a text for the reader's Claude chat. The text can be read first, and is selected when copying fails. -->
<script lang="ts">
  import { tick } from 'svelte';
  let { text }: { text: string } = $props();
  let open = $state(false), said = $state('');
  let field = $state<HTMLTextAreaElement>();

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      said = 'Copied. Paste it in a Claude Code chat.';
    } catch {
      open = true;
      await tick();
      field?.focus();
      field?.select();
      said = 'Could not copy. The text is selected below: copy it with your keyboard.';
    }
  }
</script>

<p><button class="button" onclick={copy}>Copy a prompt for a new exercise</button></p>
<p class="said" role="status">{said}</p>
<details bind:open>
  <summary>Show the prompt</summary>
  <textarea bind:this={field} readonly rows="8" aria-label="Prompt for Claude" value={text}></textarea>
</details>

<style>
  p { margin: 8px 0 4px; }
  .said:empty { display: none; }
  summary { color: var(--dim); cursor: pointer; }
  textarea { box-sizing: border-box; width: 100%; margin-top: 4px; padding: 6px; resize: vertical; border: 1px solid var(--vscode-input-border, var(--line));
    background: var(--vscode-input-background); color: var(--vscode-input-foreground); font: inherit; }
</style>
