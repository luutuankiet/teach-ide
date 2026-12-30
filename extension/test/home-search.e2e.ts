// Does the search field work with keys and mouse, under the page's content rule? `npm run build` first.
//   node --experimental-strip-types --no-warnings test/home-search.e2e.ts <folder for pictures>
import assert from 'node:assert/strict';
import path from 'node:path';
import type { Page } from 'playwright-core';
import type { HomeData } from '../src/home/data.ts';
import { readMessage } from '../src/home/messages.ts';
import { homePage } from '../src/home/page.ts';
import { indexOf, search } from '../src/home/search.ts';
import { searchFixture } from './search-fixture.ts';
import { openPage, type ThemeName } from './webview-harness.ts';

const pictures = process.argv[2];
const data = searchFixture(60), index = indexOf(data);
type Setup = { theme?: ThemeName; width?: number; isSilent?: boolean; data?: HomeData; state?: unknown };
async function open({ theme, width, isSilent, data: first = data, state }: Setup = {}) {
  let now = first === data ? index : indexOf(first);
  const home = await openPage({ html: homePage, name: 'home', theme, width, state, answer: (m) => (m.type === 'search' && !isSilent ? { type: 'found', id: m.id, found: search(now, m.query) } : null) });
  /** What the extension does after a refresh. */
  const renew = async (next: HomeData) => { now = indexOf(next); await home.send({ type: 'data', data: next }); await home.page.waitForTimeout(250); };
  await home.send({ type: 'data', data: first });
  const { page } = home, field = page.getByRole('combobox', { name: /^Search/ }), options = page.locator('.box').getByRole('option');
  const find = async (text: string) => { await field.fill(text); await page.waitForTimeout(250); };
  const end = async () => {
    assert.deepEqual(home.problems, []);
    for (const message of home.sent) assert.ok(readMessage(message), JSON.stringify(message));
    await home.close();
  };
  return { ...home, field, options, find, renew, end, last: (type: string) => home.sent.findLast((m) => m.type === type) };
}

{
  const { page, field, options, find, end, last } = await open();
  const isFocused = () => field.evaluate((e) => e === document.activeElement);
  await page.locator('nav button').first().focus();
  await page.keyboard.press('/');
  assert.ok(await isFocused());
  await page.keyboard.type('a/b');
  assert.equal(await field.inputValue(), 'a/b');
  await find('cache');
  assert.equal(await field.getAttribute('aria-expanded'), 'true');
  assert.ok(await options.first().locator('mark').count() > 0);
  await page.keyboard.press('ArrowDown');
  assert.equal(await field.getAttribute('aria-activedescendant'), await page.locator('.box [role=option][aria-selected=true]').getAttribute('id'));
  await page.keyboard.press('Enter');
  const { hits } = search(index, 'cache');
  assert.deepEqual(last('exercise'), { type: 'exercise', action: 'open', dir: hits[1].id });
  assert.equal(await options.count(), 0);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+Enter');
  assert.equal(last('exercise').action, 'reveal');
  await find('cache');
  await page.getByText('Show in list').first().click();
  assert.deepEqual(last('exercise'), { type: 'exercise', action: 'reveal', dir: hits[0].id });
  await find('zzzz');
  assert.match(await page.locator('.box').innerText(), /Nothing found/);
  await page.keyboard.press('Escape');
  assert.equal(await field.getAttribute('aria-expanded'), 'false');
  await page.keyboard.press('Escape');
  assert.equal(await field.inputValue(), '');
  for (const [text, id, item] of [['idempotent', 'roadmaps', 'loads.idempotent'], ['cte', 'skills', 'skills.cte']] as const) {
    await find(text);
    await options.first().click();
    await page.waitForTimeout(400);
    const { view } = last('view');
    assert.equal(view.page, id);
    assert.equal(view.pages[id].open, item);
    assert.ok(!('target' in view.pages[id]), 'the next tab does not jump again');
  }
  await end();
  console.log('ok: keys, mouse, nothing found, open, show in list, go to a page');
}
{
  const { page, field, options, find, send, end, last } = await open({ isSilent: true });
  await find('cache');
  const old = last('search').id;
  await find('yield');
  await send({ type: 'found', id: old, found: search(index, 'cache') });
  assert.equal(await options.count(), 0);
  await send({ type: 'found', id: last('search').id, found: null });
  await page.waitForTimeout(100);
  assert.match(await page.locator('.box').innerText(), /The search failed/);
  assert.equal(await field.getAttribute('maxlength'), '300');
  await end();
  console.log('ok: a late answer is ignored, a failure is said');
}
// Enough steps before the wanted one (they are in order of id) that it is out of sight, and another roadmap that is chosen first.
const steps = Array.from({ length: 40 }, (_, n) => ({ id: `loads.a-${n}`, title: `Airport ${n}` }));
const [loads] = data.roadmaps;
const long = { ...data, roadmaps: [{ id: 'other', title: 'Gardening', nodes: [{ id: 'other.soil', title: 'Soil' }] }, { ...loads, nodes: [...steps, ...loads.nodes] }] } as unknown as HomeData;
const JUMPS = [['idempotent', 'roadmaps', 'loads.idempotent', 'Idempotent loads'], ['Loading basics', 'roadmaps', 'loads.basics', 'Loading basics'], ['Reliable loads', 'roadmaps', 'loads', null],
  ['cte', 'skills', 'skills.cte', 'Common table expression'], ['Code', 'skills', 'skills', null]] as const;
/** The item that has the keyboard, and whether the reader sees all of it. */
const focused = (page: Page) => page.evaluate(() => {
  const item = document.activeElement as HTMLElement, { left, right, top, bottom } = item.getBoundingClientRect();
  const boxes = [item.closest('main'), item.closest('.scroll')].flatMap((box) => (box ? [box.getBoundingClientRect()] : []));
  return { id: item.dataset.id, isSeen: boxes.every((box) => left >= box.left - 1 && right <= box.right + 1 && top >= box.top - 1 && bottom <= box.bottom + 1) };
});
for (const [mode, width] of [['graph', 1000], ['outline', 1000], ['graph', 400], ['outline', 400]] as const) {
  const { page, options, find, end } = await open({ data: long, width, state: { page: 'map', pages: { roadmaps: { roadmap: 'other', mode } } } });
  for (const [text, id, item, title] of JUMPS) {
    const what = `${item}, ${mode}, ${width} px`;
    await find(text);
    await options.first().click();
    await page.waitForTimeout(300);
    assert.deepEqual(await focused(page), { id: item, isSeen: true }, what);
    assert.equal(await page.locator('main section').count(), title ? 1 : 0, what);
    if (title) assert.ok(await page.getByRole('region', { name: title }).isVisible(), what);
    if (pictures) await page.screenshot({ path: path.join(pictures, `jump-${item}-${mode}-${width}.png`) });
    const kept = await page.evaluate(() => (window as any).savedState);
    assert.deepEqual(kept.pages[id], id === 'skills' ? { open: title && item } : { roadmap: 'loads', open: title && item, mode }, what);
    const later = await open({ data: long, width, state: kept });
    await later.page.waitForTimeout(100);
    assert.equal((await focused(later.page)).id, undefined, `${what}: no jump after a reload`);
    assert.equal(await later.page.locator('main section').count(), title ? 1 : 0, what);
    await later.end();
  }
  await end();
}
console.log('ok: a result for a roadmap, milestone, topic, skill or whole map opens, shows and focuses it once');
{
  const own = { roadmap: 'loads', open: 'loads.access', mode: 'outline' };
  for (const target of [{ kind: 'topic', id: 'gone' }, { kind: 'roadmap', id: 'gone' }, { kind: 'topic', id: '"] *' }, { kind: 'cake', id: 'loads.basics' }, 7]) {
    const { page, end } = await open({ state: { page: 'roadmaps', pages: { roadmaps: { ...own, target } } } });
    await page.waitForTimeout(100);
    assert.equal((await focused(page)).id, undefined);
    assert.deepEqual(await page.evaluate(() => (window as any).savedState.pages.roadmaps), own);
    await end();
  }
  const { page, end } = await open({ state: { page: 'skills', pages: { skills: { open: 'skills.cte', target: { kind: 'skill', id: 'gone' } } } } });
  await page.waitForTimeout(100);
  assert.equal((await focused(page)).id, undefined);
  assert.deepEqual(await page.evaluate(() => (window as any).savedState.pages.skills), { open: 'skills.cte' });
  await end();
  // A step with the id of a roadmap, and the button of that roadmap above it.
  const twin = { ...long, roadmaps: [...long.roadmaps, { id: 'loads.basics', title: 'Twin', nodes: [{ id: 'twin.one', title: 'One' }] }] } as unknown as HomeData;
  const same = await open({ data: twin, state: { page: 'roadmaps', pages: { roadmaps: { mode: 'outline', target: { kind: 'milestone', id: 'loads.basics' } } } } });
  const isStep = () => same.page.evaluate(() => document.activeElement!.matches('.steps [data-id="loads.basics"]'));
  await same.page.waitForTimeout(100);
  assert.ok(await isStep());
  await same.page.getByRole('button', { name: 'Close' }).click();
  assert.ok(await isStep(), 'closing the detail goes back to the step');
  await same.end();
  console.log('ok: a target that is gone or not valid keeps the page as it was; a step with the id of a roadmap');
}
{
  const { page, sent, field, options, find, renew, end, last } = await open();
  const questions = () => sent.filter(({ type }) => type === 'search').length;
  const chosen = () => page.locator('.box [role=option][aria-selected=true] b').innerText();
  const without = (from: HomeData, dir: string) => ({ ...from, exercises: from.exercises.filter((e) => e.dir !== dir) });
  await renew(data);
  assert.equal(questions(), 0, 'nothing to ask without words');
  await find('cache');
  const { hits } = search(index, 'cache');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  assert.equal(await chosen(), hits[2].title);
  const before = questions(), less = without(data, hits[0].id);
  await renew(less);
  assert.equal(questions(), before + 1);
  assert.equal(last('search').query, 'cache');
  assert.equal(await options.first().locator('b').innerText(), hits[1].title, 'the new results are on screen');
  assert.equal(await chosen(), hits[2].title);
  assert.equal(await field.getAttribute('aria-activedescendant'), 'search-1');
  await renew(without(less, hits[2].id));
  assert.equal(questions(), before + 2);
  assert.equal(await chosen(), hits[1].title, 'the item is gone: the first one');
  // New data while the reader types: the question that still waits is the only one.
  await page.evaluate((next) => {
    const input = document.querySelector<HTMLInputElement>('[role=combobox]')!;
    input.value = 'yield';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    window.postMessage({ type: 'data', data: next }, '*');
  }, data);
  await page.waitForTimeout(250);
  assert.equal(questions(), before + 3);
  assert.equal(last('search').query, 'yield');
  await end();
  console.log('ok: new data asks the same words once more and keeps the chosen result');
}
for (const [theme, width] of [['dark', 1000], ['light', 1000], ['high-contrast', 1000], ['dark', 400]] as const) {
  const { page, find, end } = await open({ theme, width });
  await find('idempotent retry');
  assert.ok(await page.evaluate(() => { const box = document.querySelector('.box')!.getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth && box.left >= 0 && box.right <= innerWidth; }), 'nothing sticks out');
  if (pictures) await page.screenshot({ path: path.join(pictures, `search-${theme}-${width}.png`) });
  await end();
}
console.log('ok: light, high contrast and 400 px');
