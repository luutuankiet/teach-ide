// From a found exercise to a saved focus session: search, right-click, Show on Map, pick related ones, save. `npm run build` first.
//   node --experimental-strip-types --no-warnings test/exercise-path.e2e.ts <folder for pictures>
import assert from 'node:assert/strict';
import path from 'node:path';
import type { HomeData } from '../src/home/data.ts';
import { readMessage } from '../src/home/messages.ts';
import { homePage } from '../src/home/page.ts';
import { indexOf, search } from '../src/home/search.ts';
import { homeFixture } from './home-fixture.ts';
import { openPage } from './webview-harness.ts';

const pictures = process.argv[2];
const data = homeFixture(40), index = indexOf(data);
const picture = (page: any, name: string) => pictures && page.screenshot({ path: path.join(pictures, `${name}.png`) });
async function open(state?: unknown, first: HomeData = data) {
  const home = await openPage({ html: homePage, name: 'home', state, answer: (m) => (m.type === 'search' ? { type: 'found', id: m.id, found: search(index, m.query) } : null) });
  await home.send({ type: 'data', data: first });
  await home.page.waitForTimeout(200);
  const { page } = home;
  const end = async () => {
    assert.deepEqual(home.problems, []);
    for (const message of home.sent) assert.ok(readMessage(message), JSON.stringify(message));
    await home.close();
  };
  return { ...home, end, state: () => page.evaluate(() => (window as any).savedState), entry: (name: string) => page.getByRole('menuitem', { name }) };
}

const { page, sent, state, entry, end } = await open();
const field = page.getByRole('combobox', { name: /^Search/ }), options = page.locator('.box').getByRole('option');
await field.fill('exercise 7');
await page.waitForTimeout(250);
const results = await options.allInnerTexts();
const title = await options.first().locator('b').innerText();
await options.first().click({ button: 'right' });
await picture(page, 'search-menu');
assert.equal(await options.count(), results.length, 'the results stay under the menu');
await entry('Show on Map').click();
await page.waitForTimeout(1500);
const card = page.getByRole('region', { name: 'Selected item' });
assert.equal(await card.locator('h2').innerText(), title, 'the found exercise is selected on the Map');
assert.ok(!('show' in (await state()).pages.map), 'shown once');
console.log('ok: search, right-click, Show on Map');

// The found one, then a neighbour with the arrow keys.
await page.locator('canvas').focus();
await page.keyboard.press('x');
const bar = page.getByRole('group', { name: 'Picked exercises' });
assert.match(await bar.innerText(), /1 exercise picked/);
const [found] = (await state()).pages.map.picked;
await picture(page, 'map-shown');
let picked = [found];
for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowLeft']) {
  await page.keyboard.press(key);
  const other = await card.locator('header .dim').innerText();
  if (/^Exercise/.test(other) && await card.locator('h2').innerText() !== title) { await page.keyboard.press('x'); break; }
}
await page.waitForTimeout(100);
picked = (await state()).pages.map.picked;
assert.equal(picked.length, 2, 'a related exercise is picked too');
await picture(page, 'map-save-bar');
console.log('ok: a related exercise is picked on the Map', picked);

const kept = await state();
const later = await open(kept);
assert.match(await later.page.getByRole('group', { name: 'Picked exercises' }).innerText(), /2 exercises picked/);
assert.deepEqual((await later.state()).pages.map.picked, picked);
await later.end();
console.log('ok: the picks are still there after a reload');

await page.getByRole('button', { name: /Back to search/ }).click();
await page.waitForTimeout(100);
assert.deepEqual(await options.allInnerTexts(), results, 'the same results');
assert.equal(await field.inputValue(), 'exercise 7');
assert.ok(await field.evaluate((e) => e === document.activeElement));
await picture(page, 'back-to-search');
console.log('ok: back to the search with its results');

await page.keyboard.press('Escape');
await page.getByRole('button', { name: 'Map', exact: true }).click();
await page.waitForTimeout(800);
await bar.getByRole('button', { name: 'Start a new session' }).click();
await page.waitForTimeout(100);
const { save } = sent.findLast((m) => m.type === 'save')!;
assert.deepEqual([...save.focus.items].sort(), [...picked].sort(), 'the session has exactly the picked ones');
await end();
console.log('ok: the saved session has exactly the picked exercises');
