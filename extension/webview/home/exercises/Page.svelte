<!-- Placeholder for the exercise list. -->
<script lang="ts">
  import type { PageProps } from '../page-props';
  import NoExercises from '../shared/NoExercises.svelte';
  let { data, send }: PageProps = $props();
  const passed = $derived(data.exercises.filter((e) => e.state === 'done').length);
</script>

<div class="text">
  {#if data.exercises.length}
    <h2>Exercises</h2>
    <p>You have passed {passed} of {data.exercises.length}. The list is not on this page yet. Until then, use the Exercises view in the side bar.</p>
  {:else}<NoExercises {send} />{/if}
</div>
