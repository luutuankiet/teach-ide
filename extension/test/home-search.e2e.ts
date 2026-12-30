// Does the search field work with keys and mouse, under the page's content rule? `npm run build` first.
//   node --experimental-strip-types --no-warnings test/home-search.e2e.ts <folder for pictures>
import assert from 'node:assert/strict';
import path from 'node:path';
import { readMessage } from '../src/home/messages.ts';
import { homePage } from '../src/home/page.ts';
import { indexOf, search } from '../src/home/search.ts';
import { searchFixture } from './search-fixture.ts';
import { openPage, type ThemeName } from './webview-harness.ts';

const pictures = process.argv[2];
const data = searchFixture(60), index = indexOf(data);
async function open({ theme, width, isSilent }: { theme?: ThemeName; width?: number; isSilent?: boolean } = {}) {
  const home = await openPage({ html: homePage, name: 'home', theme, width, answer: (m) => (m.type === 'search' && !isSilent ? { type: 'found', id: m.id, found: search(index, m.query) } : null) });
  await home.send({ type: 'data', data });
  const { page } = home, field = page.getByRole('combobox', { name: /^Search/ }), options = page.locator('.box').getByRole('option');
  const find = async (text: string) => { await field.fill(text); await page.waitForTimeout(250); };
  const end = async () => {
    assert.deepEqual(home.problems, []);
    for (const message of home.sent) assert.ok(readMessage(message), JSON.stringify(message));
    await home.close();
  };
  return { ...home, field, options, find, end, last: (type: string) => home.sent.findLast((m) => m.type === type) };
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
  for (const [text, id, target] of [['idempotent', 'roadmaps', { kind: 'topic', id: 'loads.idempotent' }], ['cte', 'skills', { kind: 'skill', id: 'skills.cte' }]] as const) {
    await find(text);
    await options.first().click();
    await page.waitForTimeout(400);
    const { view } = last('view');
    assert.equal(view.page, id);
    assert.deepEqual(view.pages[id].target, target);
  }
  await end();
  console.log('ok: keys, mouse, nothing found, open, show in list, go to a page with its target');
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
for (const [theme, width] of [['dark', 1000], ['light', 1000], ['high-contrast', 1000], ['dark', 400]] as const) {
  const { page, find, end } = await open({ theme, width });
  await find('idempotent retry');
  assert.ok(await page.evaluate(() => { const box = document.querySelector('.box')!.getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth && box.left >= 0 && box.right <= innerWidth; }), 'nothing sticks out');
  if (pictures) await page.screenshot({ path: path.join(pictures, `search-${theme}-${width}.png`) });
  await end();
}
console.log('ok: light, high contrast and 400 px');
