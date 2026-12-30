<!-- Placeholder for the skills. -->
<script lang="ts">
  import type { PageProps } from '../page-props';
  let { data }: PageProps = $props();
  const skills = $derived(Object.values(data.skillCounts).filter((s) => !s.isGroup).length);
</script>

<div class="text">
  <h2>Skills</h2>
  <p>{data.skillSource === 'none' ? 'There is no skill map to show.' : `Your skill map has ${skills} skills. The list is not on this page yet; the Map page shows them.`}</p>
</div>
