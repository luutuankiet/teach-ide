// Does the frame of the exercise home work under the page's content rule? `npm run build` first.
//   node --experimental-strip-types --no-warnings test/home.e2e.ts <folder for pictures>
import assert from 'node:assert/strict';
import path from 'node:path';
import type { HomeData } from '../src/home/data.ts';
import { PAGE_IDS, readMessage } from '../src/home/messages.ts';
import { homePage } from '../src/home/page.ts';
import { homeFixture } from './home-fixture.ts';
import { openPage, type ThemeName } from './webview-harness.ts';

const pictures = process.argv[2];
type Setup = { data?: HomeData | null; state?: unknown; saved?: unknown; theme?: ThemeName; width?: number };
async function open({ data = homeFixture(30), state, saved, theme, width }: Setup = {}) {
  const home = await openPage({ html: homePage, name: 'home', state, theme, width, answer: (m) => (m.type === 'ready' && saved ? { type: 'view', view: saved } : null) });
  if (data) await home.send({ type: 'data', data });
  await home.page.waitForTimeout(150);
  const shot = async (name: string) => { if (pictures) await home.page.screenshot({ path: path.join(pictures, `home-${name}.png`) }); };
  const end = async () => {
    assert.deepEqual(home.problems, []);
    for (const message of home.sent) assert.ok(readMessage(message), JSON.stringify(message));
    await home.close();
  };
  const current = () => home.page.locator('nav [aria-current=page]').innerText();
  return { ...home, shot, end, current, text: () => home.page.locator('main').innerText() };
}
const ok = (what: string) => console.log(`ok: ${what}`);

{
  const home = await open();
  for (const id of PAGE_IDS) {
    await home.page.locator('nav button', { hasText: new RegExp(`^${id}$`, 'i') }).click();
    await home.page.waitForTimeout(id === 'map' ? 1500 : 100);
    assert.equal((await home.current()).toLowerCase(), id);
    if (id === 'map') assert.equal(await home.page.locator('canvas').count(), 1);
    else assert.ok((await home.text()).length > 20);
    await home.shot(`${id}-dark`);
  }
  await home.page.waitForTimeout(400);
  assert.equal(home.sent.findLast((m) => m.type === 'view').view.page, 'focus');
  assert.equal(await home.page.evaluate(() => (window as any).savedState.page), 'focus');
  await home.page.getByRole('button', { name: 'Refresh' }).click();
  assert.equal(home.sent.at(-1).type, 'refresh');
  await home.end();
  ok('each page opens, and the page is kept');
}
{
  const home = await open({ state: { page: 'skills', pages: {} }, saved: { page: 'focus', pages: {} } });
  assert.equal(await home.current(), 'Skills');
  await home.end();
  const fresh = await open({ saved: { page: 'map', pages: { map: { legendOpen: true } } } });
  assert.equal(await fresh.current(), 'Map');
  assert.equal(await fresh.page.getByRole('button', { name: /Legend/ }).getAttribute('aria-expanded'), 'true');
  await fresh.end();
  const odd = await open({ state: { page: 'gone' } });
  assert.equal(await odd.current(), 'Exercises');
  await odd.end();
  ok('a reload keeps its own view, a new tab gets the last one, a view that is not valid is ignored');
}
{
  const home = await open({ data: null });
  assert.match(await home.text(), /Loading/);
  await home.send({ type: 'failed', message: 'no disk' });
  await home.page.getByRole('alert').waitFor();
  const files = [1, 2].map((n) => ({ code: 'unreadable', file: `/learner/${n}.json`, message: `/learner/${n}.json cannot be read` }));
  await home.send({ type: 'data', data: homeFixture(0, { problems: files }) });
  await home.page.getByRole('button', { name: 'Make a first exercise' }).click();
  assert.equal(home.sent.at(-1).type, 'firstExercise');
  assert.equal(await home.page.getByRole('alert').count(), 0);
  await home.page.getByText('2 problems with your files').click();
  assert.ok(await home.page.getByText('/learner/2.json cannot be read').isVisible());
  await home.shot('empty-problems');
  await home.page.keyboard.press('Shift+Tab'); // Refresh, the search field, then the last page button
  await home.page.keyboard.press('Shift+Tab');
  await home.page.keyboard.press('Shift+Tab');
  assert.notEqual(await home.page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle), 'none');
  await home.page.keyboard.press('Enter');
  assert.equal(await home.current(), 'Focus');
  await home.shot('keyboard');
  await home.page.locator('nav button', { hasText: 'Roadmaps' }).click();
  assert.match(await home.text(), /no roadmap on this computer/);
  await home.end();
  ok('loading, failed, empty, no roadmaps and problems; the keyboard changes the page');
}
for (const [theme, width] of [['light', 1000], ['high-contrast', 1000], ['dark', 400]] as const) for (const page of ['exercises', 'map']) {
  const home = await open({ theme, width, state: { page, pages: {} } });
  await home.page.waitForTimeout(page === 'map' ? 1500 : 0);
  assert.ok(await home.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out');
  await home.shot(`${page}-${theme}-${width}`);
  await home.end();
}
ok('light, high contrast and 400 px');
