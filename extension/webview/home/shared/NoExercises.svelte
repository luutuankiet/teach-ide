<!-- For a page that has nothing to show before the first exercise. -->
<script lang="ts">
  import type { FromHome } from '../../../src/home/messages';
  let { send }: { send: (message: FromHome) => void } = $props();
</script>

<h2>No exercises yet</h2>
<p>Claude makes them for you. Say what you want to learn, or ask for an exercise in any Claude Code chat.</p>
<button class="button main" onclick={() => send({ type: 'firstExercise' })}>Make a first exercise</button>
