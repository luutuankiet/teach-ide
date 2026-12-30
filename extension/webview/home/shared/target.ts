// The item a search result asks a page to show: read once from the page's view, then left out of it.
import type { PageView, Target } from '../../../src/home/messages';

const KINDS = ['roadmap', 'milestone', 'topic', 'skill'];

export function targetOf({ target }: PageView): Target | null {
  const { kind, id } = (target ?? {}) as Partial<Target>;
  return typeof kind === 'string' && KINDS.includes(kind) && typeof id === 'string' ? { kind, id } : null;
}

/** Scrolls to the item with this `data-id` and puts the keyboard on it. A step may have the id of a roadmap, so a step is looked for among the steps. */
export function showItem(page: HTMLElement, id: string, isStep: boolean) {
  const item = page.querySelector<HTMLElement>(`${isStep ? '.steps ' : ''}[data-id="${CSS.escape(id)}"]`);
  item?.scrollIntoView({ block: 'center', inline: 'center' });
  item?.focus({ preventScroll: true });
}
