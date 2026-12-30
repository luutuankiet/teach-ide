<!-- Placeholder for the roadmaps. -->
<script lang="ts">
  import type { PageProps } from '../page-props';
  let { data }: PageProps = $props();
</script>

<div class="text">
  <h2>Roadmaps</h2>
  {#if data.roadmapStatus.message}<p>{data.roadmapStatus.message}</p>
  {:else}
    <ul>{#each data.roadmaps as { id, title } (id)}<li>{title}</li>{/each}</ul>
    <p>The steps of each roadmap are not on this page yet.</p>
  {/if}
</div>
