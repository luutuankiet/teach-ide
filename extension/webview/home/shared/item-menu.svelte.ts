// The one right-click menu for exercises and search results: which item it is open for, and the ways to open it. `ItemMenu.svelte` draws it.
import type { HomeExercise } from '../../../src/home/data';
import type { FromHome } from '../../../src/home/messages';

/** `exercise` is null for an item of a session that is not on this computer. `open` is only there for a roadmap, a part of one or a skill: those have the short menu.
 *  `onLeave` runs when an action goes somewhere else. */
export type MenuItem = { id: string; title: string; exercise: HomeExercise | null; from: 'search' | 'page'; send: (message: FromHome) => void; open?: () => void; onLeave?: () => void };
type Open = MenuItem & { x: number; y: number; opener: HTMLElement | null };

class ItemMenu {
  open = $state.raw<Open | null>(null);

  /** Shift + right-click keeps the menu of the editor. */
  onContext(event: MouseEvent, item: MenuItem) {
    if (event.shiftKey) return;
    event.preventDefault();
    const row = event.currentTarget as HTMLElement;
    const focused = document.activeElement as HTMLElement | null;
    const isInside = !!focused && focused !== document.body && (row.contains(focused) || item.from === 'search');
    this.show(item, event.clientX, event.clientY, isInside ? focused : row.querySelector<HTMLElement>('[data-stop], [data-do=open]') ?? row);
  }
  /** Shift+F10 and the menu key. `at` is the row to open under. Says whether it was one of them. */
  onKey(event: KeyboardEvent, item: MenuItem, at: HTMLElement): boolean {
    if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return false;
    event.preventDefault();
    event.stopPropagation();
    this.showUnder(item, at, event.target as HTMLElement);
    return true;
  }
  showUnder(item: MenuItem, at: HTMLElement, opener = at) {
    const box = at.getBoundingClientRect();
    this.show(item, box.left + 24, Math.min(box.bottom, box.top + 28), opener);
  }
  private show(item: MenuItem, x: number, y: number, opener: HTMLElement | null) { this.open = { ...item, x, y, opener }; }
  /** The keyboard goes back to where it was, unless the action went somewhere else. */
  close(isLeaving = false) {
    const was = this.open;
    this.open = null;
    if (isLeaving) was?.onLeave?.(); else was?.opener?.focus({ preventScroll: true });
  }
}
export const itemMenu = new ItemMenu();
