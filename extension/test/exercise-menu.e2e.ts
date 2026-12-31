// Does the right-click menu work in the list, the search and a session, by mouse and keyboard? `npm run build` first.
//   node --experimental-strip-types --no-warnings test/exercise-menu.e2e.ts <folder for pictures>
import assert from 'node:assert/strict';
import path from 'node:path';
import { homePage } from '../src/home/page.ts';
import { indexOf, search } from '../src/home/search.ts';
import { homeFixture } from './home-fixture.ts';
import { searchFixture } from './search-fixture.ts';
import { openPage } from './webview-harness.ts';

const pictures = process.argv[2];
const AT = '2026-01-01T00:00:00Z', ID = 'ex:topic-7/exercise-7', AWAY = 'ex:elsewhere/gone';
const focus = { version: 1, active: 's', sessions: { s: { id: 's', title: 'Now', source: { kind: 'custom', id: null }, items: [ID, AWAY], createdAt: AT, updatedAt: AT, notesAt: null, endedAt: null, notes: '' } } };
// This one has a topic that no roadmap and no skill knows.
const loose = homeFixture(40);
Object.assign(loose.exercises[3], { topic: 'odd-things', name: 'odd-one', title: 'Odd one' });
const own = { ...loose, focus } as unknown as typeof loose;

async function open(page: string, width = 1000, data = own) {
  const index = indexOf(data);
  const home = await openPage({ html: homePage, name: 'home', width, state: { page, pages: {} }, answer: (m) => (m.type === 'search' ? { type: 'found', id: m.id, found: search(index, m.query) } : null) });
  await home.send({ type: 'data', data });
  await home.page.waitForTimeout(200);
  // A long list starts with its topics closed.
  if (page === 'exercises') await home.page.getByRole('button', { name: 'Expand all' }).click();
  const menu = home.page.getByRole('menu');
  const hasFocus = (selector: string) => home.page.evaluate((s) => document.activeElement!.matches(s), selector);
  const end = async () => { assert.deepEqual(home.problems, []); await home.close(); };
  return { ...home, menu, hasFocus, end, last: () => home.sent.findLast((m) => m.type !== 'view'), entry: (name: string) => home.page.getByRole('menuitem', { name }) };
}

{
  const { page, menu, hasFocus, entry, last, end } = await open('exercises');
  const row = page.locator('main li[data-dir]', { hasText: 'Exercise 7' }).first();
  await row.click({ button: 'right' });
  assert.deepEqual(await menu.getByRole('menuitem').allInnerTexts(), ['Open', 'Check', 'Chat', 'Show on Map', 'Show in tree', 'Pick', 'Mark done']);
  if (pictures) await page.screenshot({ path: path.join(pictures, 'list-menu.png') });
  await entry('Pick').click();
  assert.ok(await row.getByRole('checkbox').isChecked());
  for (const key of ['Shift+F10', 'ContextMenu']) {
    await row.locator('[data-stop]').focus();
    await page.keyboard.press(key);
    assert.equal(await menu.count(), 1, key);
    await page.keyboard.press('ArrowUp');
    assert.ok(await entry('Mark done').evaluate((e) => e === document.activeElement), 'up from the first goes to the last');
    await page.keyboard.press('Escape');
    assert.equal(await menu.count(), 0);
    assert.ok(await hasFocus('li[data-dir] [data-stop]'), 'the keyboard goes back to the row');
  }
  await page.keyboard.press('Shift+F10');
  await page.keyboard.press('Enter');
  assert.equal(last()!.action, 'open');
  await page.locator('main li[data-dir]', { hasText: 'Odd one' }).click({ button: 'right' });
  assert.equal(await entry('Show on Map').getAttribute('aria-disabled'), 'false', 'an exercise without a place is on the Map too');
  await entry('Show on Map').click();
  await page.waitForTimeout(1000);
  assert.equal(await page.getByRole('region', { name: 'Selected item' }).locator('h2').innerText(), 'Odd one');
  await end();
  console.log('ok: the list, by mouse and keyboard');
}
{
  const { page, menu, hasFocus, entry, last, end } = await open('exercises');
  const field = page.getByRole('combobox', { name: /^Search/ });
  await field.fill('exercise 7');
  await page.waitForTimeout(250);
  await page.keyboard.press('Shift+F10');
  assert.equal(await menu.count(), 1);
  await page.keyboard.press('Escape');
  assert.ok(await hasFocus('[role=combobox]'));
  assert.equal(await field.getAttribute('aria-expanded'), 'true', 'the results stay');
  await page.keyboard.press('Shift+F10');
  await entry('Show in tree').click();
  assert.equal(last()!.action, 'reveal');
  await end();
  console.log('ok: the search, by keyboard');
}
type Named = { id: string; title?: string; parent?: string | null };
const mapped = searchFixture(60);
const roadmap = mapped.roadmaps[0] as unknown as Named & { nodes: Named[] }, skills = mapped.skillMap as unknown as { nodes: Named[] };
const nameOf = (item?: Named) => item?.title ?? item?.id ?? '';
const WORDS: Record<string, string> = { Skill: nameOf(skills.nodes.at(-1)), Topic: nameOf(roadmap.nodes.find((n) => n.parent)), Milestone: nameOf(roadmap.nodes.find((n) => !n.parent)), Roadmap: nameOf(roadmap) };
for (const kind of Object.keys(WORDS)) {
  const { page, menu, entry, end } = await open('exercises', 1000, mapped);
  const field = page.getByRole('combobox', { name: /^Search/ });
  const words = WORDS[kind];
  const result = page.locator('.box [role=option]').filter({ has: page.locator('.kind', { hasText: kind }) }).first();
  for (const name of ['Show on Map', 'Open']) {
    await field.fill('');
    await field.fill(words);
    await result.click({ button: 'right' });
    assert.deepEqual(await menu.getByRole('menuitem').allInnerTexts(), ['Open', 'Show on Map'], kind);
    const title = await result.locator('b').innerText();
    await entry(name).click();
    await page.waitForTimeout(800);
    if (name === 'Show on Map') assert.equal(await page.getByRole('region', { name: 'Selected item' }).locator('h2').innerText(), title, kind);
    else assert.equal(await page.locator('nav [aria-current=page]').innerText(), kind === 'Skill' ? 'Skills' : 'Roadmaps');
  }
  await end();
  console.log(`ok: a found ${kind.toLowerCase()} has a menu too`);
}
{
  const { page, menu, hasFocus, entry, end } = await open('focus');
  const away = page.locator(`li[data-item="${AWAY}"]`);
  await away.locator('[data-do=open]').focus();
  for (const key of ['Shift+F10', 'Enter']) {
    await page.keyboard.press(key);
    assert.equal(await menu.count(), 1, key);
    assert.match(await entry('Show on Map').innerText(), /Not linked to the Map/);
    assert.match(await entry('Open').innerText(), /Not on this computer/);
    await page.keyboard.press('Escape');
    assert.ok(await hasFocus(`li[data-item="${AWAY}"] [data-do=open]`));
  }
  await away.click({ button: 'right' });
  if (pictures) await page.screenshot({ path: path.join(pictures, 'session-menu.png') });
  await page.keyboard.press('Escape');
  await page.locator(`li[data-item="${ID}"]`).click({ button: 'right' });
  await entry('Show on Map').click();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: /Back to Focus/ }).click();
  assert.equal(await page.locator('main li[data-item]').count(), 2);
  await end();
  console.log('ok: a focus session, also for an exercise that is not on this computer');
}
