<!-- Placeholder for the focus sessions. -->
<script lang="ts">
  import type { PageProps } from '../page-props';
  let { data }: PageProps = $props();
  const count = $derived(Object.keys(data.focus.sessions).length);
</script>

<div class="text">
  <h2>Focus</h2>
  <p>A focus session is a small set of exercises you want to finish next. You have {count === 1 ? '1 session' : `${count} sessions`}. They are not on this page yet.</p>
</div>
