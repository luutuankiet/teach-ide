<!-- Draws the right-click menu of an exercise or a search result. Its words are those of the same menu in gh-md-editor. -->
<script lang="ts">
  import type { ExerciseAction } from '../../../src/home/messages';
  import { changes } from '../focus/changes.svelte';
  import { itemMenu, type MenuItem } from './item-menu.svelte';
  let { isOnMap, showOnMap }: { isOnMap: (id: string) => boolean; showOnMap: (item: MenuItem) => void } = $props();

  type Entry = { label: string; off?: string; isLeaving?: boolean; run: () => void };
  const AWAY = 'Not on this computer';
  const item = $derived(itemMenu.open);
  const groups = $derived.by((): Entry[][] => {
    if (!item) return [];
    // Kept here: `item` is already gone when an entry runs.
    const chosen = item, { exercise, send, id } = chosen, off = exercise ? undefined : AWAY;
    const act = (label: string, action: ExerciseAction, isLeaving = false): Entry => ({ label, off, isLeaving, run: () => exercise && send({ type: 'exercise', action, dir: exercise.dir }) });
    const isPicked = changes.picks.includes(id), isMarked = exercise?.coreState === 'marked';
    const mark: Entry[] = !exercise || exercise.coreState === 'passed' ? []
      : [{ label: isMarked ? 'Undo mark' : 'Mark done', run: () => send({ type: 'save', save: { mark: { dir: exercise.dir, done: !isMarked } } }) }];
    const onMap: Entry = { label: 'Show on Map', off: isOnMap(id) ? undefined : 'Not linked to the Map', isLeaving: true, run: () => showOnMap(chosen) };
    if (chosen.open) return [[{ label: 'Open', isLeaving: true, run: chosen.open }, onMap]];
    return [
      [act('Open', 'open', true), act('Check', 'check', true), act('Chat', 'chat', true)],
      [onMap, act('Show in tree', 'reveal', true)],
      [{ label: isPicked ? 'Take out' : 'Pick', run: () => changes.setPicked(id, !isPicked) }, ...mark],
    ];
  });

  let menu = $state<HTMLElement>(), wide = $state(0), high = $state(0), inWide = $state(0), inHigh = $state(0);
  const left = $derived(Math.max(4, Math.min(item?.x ?? 0, inWide - wide - 4)));
  const top = $derived(Math.max(4, Math.min(item?.y ?? 0, inHigh - high - 4)));
  const buttons = () => [...menu?.querySelectorAll<HTMLElement>('button') ?? []];
  $effect(() => { if (item) buttons()[0]?.focus({ preventScroll: true }); });

  function choose({ off, isLeaving, run }: Entry) {
    if (off) return;
    itemMenu.close(isLeaving);
    run();
  }
  function onKey(event: KeyboardEvent) {
    event.stopPropagation();
    if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); return itemMenu.close(); }
    const all = buttons(), at = all.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: (at + 1) % all.length, ArrowUp: (at - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    all[to].focus();
  }
  const isOutside = (event: Event) => !!item && !menu?.contains(event.target as Node);
</script>

<svelte:window bind:innerWidth={inWide} bind:innerHeight={inHigh} onblur={() => item && itemMenu.close()} onresize={() => item && itemMenu.close()}
  onpointerdowncapture={(event) => isOutside(event) && itemMenu.close()} onwheelcapture={(event) => isOutside(event) && itemMenu.close()} />
{#if item}
  <div class="menu" role="menu" tabindex="-1" aria-label="Actions for {item.title}" bind:this={menu} bind:offsetWidth={wide} bind:offsetHeight={high}
    style:left="{left}px" style:top="{top}px" onkeydown={onKey} oncontextmenu={(event) => event.preventDefault()}>
    {#each groups as entries, n (n)}
      {#if n}<div class="line" role="separator"></div>{/if}
      {#each entries as entry (entry.label)}
        <button role="menuitem" tabindex="-1" aria-disabled={!!entry.off} onclick={() => choose(entry)} onpointermove={(event) => event.currentTarget.focus({ preventScroll: true })}>
          <span>{entry.label}</span>{#if entry.off}<span class="off">{entry.off}</span>{/if}</button>
      {/each}
    {/each}
  </div>
{/if}

<style>
  .menu { position: fixed; z-index: 40; box-sizing: border-box; min-width: 190px; max-width: calc(100vw - 8px); max-height: calc(100vh - 8px); overflow: auto; padding: 4px; border: 1px solid var(--vscode-menu-border, var(--line)); border-radius: 5px;
    background: var(--vscode-menu-background, var(--bg)); color: var(--vscode-menu-foreground, var(--fg)); box-shadow: 0 2px 8px var(--vscode-widget-shadow, transparent); }
  button { display: flex; justify-content: space-between; gap: 20px; width: 100%; padding: 4px 10px; border: 0; border-radius: 3px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  button:focus { outline: 1px solid var(--vscode-menu-selectionBorder, transparent); outline-offset: -1px; background: var(--vscode-menu-selectionBackground); color: var(--vscode-menu-selectionForeground); }
  button[aria-disabled=true] { cursor: default; color: var(--vscode-disabledForeground, var(--dim)); }
  button[aria-disabled=true]:focus { outline-color: var(--vscode-focusBorder); background: none; }
  .off { font-size: 12px; }
  .line { height: 1px; margin: 4px 0; background: var(--vscode-menu-separatorBackground, var(--line)); }
</style>
