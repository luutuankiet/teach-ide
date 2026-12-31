// Does the exercise list work under the page's content rule, and does it agree with the teach command? `npm run build` first.
//   node --experimental-strip-types --no-warnings test/home-exercises.e2e.ts <folder for pictures>
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { HomeData } from '../src/home/data.ts';
import { readMessage } from '../src/home/messages.ts';
import { homePage } from '../src/home/page.ts';
import { dayName } from '../webview/home/exercises/list.ts';
import { homeFixture } from './home-fixture.ts';
import { learnerFolder } from './learner-folder.ts';
import { openPage, type ThemeName } from './webview-harness.ts';
// @ts-ignore: plain JS shared with the plugin
import { homeData } from '../../plugin/skills/teach-ide/scripts/home-data.mjs';

const pictures = process.argv[2];
const ok = (what: string) => console.log(`ok: ${what}`);
/** A long list starts closed: `asIs` leaves it so, as does a saved state. */
async function open(data: HomeData, { state, theme, width, asIs = !!state }: { state?: unknown; theme?: ThemeName; width?: number; asIs?: boolean } = {}) {
  const home = await openPage({ html: homePage, name: 'home', state, theme, width });
  await home.send({ type: 'data', data });
  if (data.exercises.length) await home.page.locator('main section').first().waitFor();
  if (!asIs && data.exercises.length > 30) await home.page.getByRole('button', { name: 'Expand all' }).click();
  const end = async () => {
    assert.deepEqual(home.problems, []);
    for (const message of home.sent) assert.ok(readMessage(message), JSON.stringify(message));
    await home.close();
  };
  const shot = async (name: string) => { if (pictures) await home.page.screenshot({ path: path.join(pictures, `exercises-${name}.png`) }); };
  return { ...home, end, shot, rows: home.page.locator('li[data-dir]'), status: home.page.getByRole('status'), focused: () => home.page.evaluate(() => document.activeElement?.textContent?.trim()) };
}
/** Every state and level, and tries on many days. */
function busy(count: number): HomeData {
  const data = homeFixture(count);
  const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
  data.exercises.forEach((e, n) => {
    e.level = ['intro', 'core', 'stretch'][n % 3];
    if (n % 9 === 2) e.coreState = 'marked';
    if (e.coreState === 'passed' || e.coreState === 'trying') Object.assign(e, { tries: 1 + (n % 4), last: day(n % 90).toISOString() });
  });
  data.activity = Array.from({ length: 60 }, (_, n) => ({ d: dayName(day(n * 3)), tries: 1 + (n % 7), passes: n % 2 })).reverse();
  return data;
}

{
  const learner = learnerFolder();
  try {
    const teach = path.join(import.meta.dirname, '../../plugin/skills/teach-ide/scripts/teach.mjs');
    const said = execFileSync(process.execPath, [teach, 'brief', '--topic', 'loops strings', '--limit', '99', '--project', learner.project], { encoding: 'utf8' });
    const data: HomeData = homeData([learner.project]) as any;
    const home = await open(data);
    assert.equal(await home.rows.count(), 4);
    for (const e of data.exercises) {
      const line = said.split('\n').find((one) => one.includes(`${e.topic}/${e.name} (`));
      assert.ok(line, `teach names ${e.name}`);
      const row = await home.page.locator(`li[data-dir="${e.dir}"]`).innerText();
      const [state, inTeach] = [/Passed|Trying|Not started|Marked by you/.exec(row)![0], /\((\w+), (passed|marked|not started|\d+ tr)/.exec(line)!];
      assert.equal({ Passed: 'passed', Trying: 'trying', 'Not started': 'not started', 'Marked by you': 'marked' }[state], /^\d/.test(inTeach[2]) ? 'trying' : inTeach[2]);
      assert.ok(row.includes(inTeach[1]), 'level');
      const tries = /(\d+ (?:try|tries)),/.exec(line)?.[1]; // teach says the number only for one still being tried
      if (tries) assert.ok(row.includes(tries), `${row} has ${tries}`);
    }
    await home.end();
  } finally { learner.end(); }
  ok('states, levels and tries are those of the teach command');
}
{
  const data = busy(60), home = await open(data);
  const first = home.rows.filter({ hasText: 'Not started' }).first(), dir = await first.getAttribute('data-dir');
  for (const [name, action] of [[/^Exercise/, 'open'], [/^Check/, 'check'], [/^Chat/, 'chat'], [/^Show in tree/, 'reveal']] as const) {
    await first.getByRole('button', { name }).click();
    assert.deepEqual(home.sent.findLast((m) => m.type === 'exercise'), { type: 'exercise', action, dir });
  }
  assert.equal(await home.rows.filter({ hasText: 'Passed' }).first().getByRole('button', { name: /mark/i }).count(), 0);
  await home.page.getByLabel('State').selectOption('todo');
  const before = await home.rows.count();
  await first.getByRole('button', { name: /^Mark done/ }).focus();
  await home.page.keyboard.press('Enter');
  assert.deepEqual(home.sent.findLast((m) => m.type === 'save'), { type: 'save', save: { mark: { dir, done: true } } });
  await home.send({ type: 'data', data: { ...data, exercises: data.exercises.map((e) => (e.dir === dir ? { ...e, coreState: 'marked' } : e)) } });
  await home.page.waitForTimeout(100);
  assert.equal(await home.rows.count(), before - 1);
  assert.match(await home.focused() ?? '', /^Exercise/, 'the keyboard is still in the list');
  await home.page.getByLabel('State').selectOption('marked');
  await home.page.locator(`li[data-dir="${dir}"]`).getByRole('button', { name: /^Undo mark/ }).click();
  assert.equal(home.sent.findLast((m) => m.type === 'save').save.mark.done, false);
  await home.end();
  ok('row actions, mark and undo');
}
{
  const home = await open(busy(60));
  await home.page.getByLabel('Filter by title or topic').fill('nothing like it');
  assert.match(await home.page.locator('main').innerText(), /No exercise matches/);
  await home.page.getByRole('button', { name: 'Clear filters' }).click();
  await home.page.getByLabel('Level').selectOption('core');
  assert.equal(await home.rows.count(), 20);
  assert.equal(await home.status.innerText(), '20 of 60 shown');
  const topic = home.page.locator('h3 button').first();
  await topic.focus();
  await home.page.keyboard.press('ArrowDown');
  assert.match(await home.focused() ?? '', /^Exercise/);
  assert.notEqual(await home.page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle), 'none');
  await home.page.keyboard.press('Home');
  await home.page.keyboard.press('Enter');
  assert.equal(await topic.getAttribute('aria-expanded'), 'false');
  await home.page.locator('main').evaluate((main) => { main.scrollTop = 150; });
  await home.page.waitForTimeout(500);
  const state = await home.page.evaluate(() => (window as any).savedState);
  await home.end();
  const again = await open(busy(60), { state });
  await again.page.waitForTimeout(100);
  assert.deepEqual([await again.rows.count(), await again.page.locator('main').evaluate((main) => main.scrollTop)], [20, 150], 'the topic closed under the filter is open again');
  await again.end();
  ok('filters, keys, and a reload brings back filters and scroll');
}
{
  const home = await open(busy(1000));
  const time = (act: string) => home.page.evaluate(async (what) => {
    const from = performance.now(), field = document.querySelector<HTMLInputElement>('.filters input')!;
    const button = [...document.querySelectorAll<HTMLElement>('.filters button')].find(({ textContent }) => textContent === what);
    if (button) button.click();
    else { field.value = what; field.dispatchEvent(new Event('input', { bubbles: true })); }
    await new Promise((done) => { requestAnimationFrame(() => setTimeout(done)); });
    return Math.round(performance.now() - from);
  }, act);
  const times = { filter: await time('9'), clear: await time(''), collapse: await time('Collapse all'), expand: await time('Expand all') };
  assert.equal(await home.rows.count(), 1000);
  console.log('1000 exercises, ms:', JSON.stringify(times));
  for (const [what, ms] of Object.entries(times)) assert.ok(ms < 1000, `${what} took ${ms} ms`);
  await home.end();
  ok('1000 exercises');
}

/** Invented exercises with the worst names: a long sentence, and one word without a break. */
function longNames(): HomeData {
  const data = busy(200);
  data.exercises.forEach((e, n) => { if (n % 3) e.title = n % 3 === 1 ? 'Count the words of a long sentence that never seems to end '.repeat(6) : 'averyveryverylongname'.repeat(20); });
  const [{ topicPath }] = data.exercises;
  data.topicMeta = { [topicPath]: { title: 'A topic with a name as long as a whole sentence '.repeat(5) } } as any;
  return data;
}
for (const width of [1000, 700, 400, 280]) {
  const home = await open(longNames(), { width });
  const seen = await home.page.evaluate(() => ({
    row: Math.max(...[...document.querySelectorAll('li[data-dir]')].map((li) => li.getBoundingClientRect().height)),
    header: Math.max(...[...document.querySelectorAll('h3')].map((h3) => h3.getBoundingClientRect().height)),
    sideways: document.querySelector('main')!.scrollWidth - document.querySelector('main')!.clientWidth,
  }));
  assert.ok(seen.row <= 60 && seen.header <= 32 && seen.sideways === 0, `${width} px: ${JSON.stringify(seen)}`);
  const long = home.rows.filter({ hasText: 'averyvery' }).first();
  assert.ok((await long.locator('.title').getAttribute('title'))!.startsWith('averyveryverylongname'.repeat(20)), 'the mouse gets the whole title');
  await long.locator('.title').focus();
  await home.page.keyboard.press('ArrowDown');
  await home.page.keyboard.press('ArrowUp');
  await long.locator('.full').waitFor();
  assert.equal(await home.page.evaluate(() => document.querySelector('main')!.scrollWidth > document.querySelector('main')!.clientWidth), false, 'nor does the whole title stick out');
  await home.shot(`long-names-${width}`);
  if (width <= 800) {
    const more = long.getByRole('button', { name: /^Details/ }), mark = long.getByRole('button', { name: /^(Check):/ });
    assert.equal(await mark.isVisible(), false);
    await more.focus();
    await home.page.keyboard.press('Enter');
    assert.deepEqual([await more.getAttribute('aria-expanded'), await mark.isVisible()], ['true', true]);
    assert.ok(await long.evaluate((li) => li.getBoundingClientRect().height < 320), 'open, the row is bounded too');
    await home.shot(`details-${width}`);
  }
  await home.end();
}
ok('rows of at most 60 px and headers of one line, whatever the names are');
{
  const home = await open(busy(200), { asIs: true }), headers = home.page.locator('h3 button');
  const states = () => headers.evaluateAll((all) => all.map((one) => one.getAttribute('aria-expanded') === 'true'));
  const topics = await headers.count();
  assert.ok(topics > 2);
  assert.deepEqual([await home.rows.count(), (await states()).includes(true)], [0, false], 'a long list starts closed');
  await home.shot('closed');
  await headers.nth(1).click();
  const search = home.page.getByLabel('Filter by title or topic');
  await search.fill('exercise 1');
  assert.ok((await states()).every(Boolean), 'a filter opens what it found');
  await headers.nth(0).click();
  assert.equal((await states())[0], false);
  await search.fill('exercise');
  assert.ok((await states()).every(Boolean), 'the next filter opens it again');
  await home.page.getByRole('button', { name: 'Collapse all' }).click();
  assert.ok(!(await states()).includes(true));
  await home.page.getByRole('button', { name: 'Clear filters' }).click();
  const own = Array.from({ length: topics }, (_, n) => n === 1);
  assert.deepEqual(await states(), own, 'closing under a filter is not remembered');
  await home.page.waitForTimeout(400);
  const state = await home.page.evaluate(() => (window as any).savedState);
  await home.end();
  const again = await open(busy(200), { state });
  assert.deepEqual(await again.page.locator('h3 button').evaluateAll((all) => all.map((one) => one.getAttribute('aria-expanded') === 'true')), own);
  await again.end();
  ok('a long list starts closed, a filter opens it, and the choices come back after a reload');
}
for (const width of [1000, 400]) {
  const home = await open(busy(200), { width });
  /** What the reader sees at the edges of a title: the row itself, or something lying over it. */
  const covered = () => home.page.evaluate(() => {
    const own = document.activeElement!, { left, top, bottom } = own.getBoundingClientRect();
    return [top + 1, bottom - 1].some((y) => !own.contains(document.elementFromPoint(left + 5, y)));
  });
  const titles = home.page.locator('li [data-stop]'), last = 25;
  await titles.nth(last).focus();
  for (let n = 0; n < last; n++) {
    await home.page.keyboard.press('ArrowUp');
    assert.equal(await covered(), false, `${width} px: ${await home.focused()} is under a header`);
  }
  await home.page.locator('li input[type=checkbox]').first().check();
  await home.page.getByRole('group', { name: 'Picked exercises' }).waitFor();
  await titles.first().focus();
  for (let n = 0; n < last; n++) {
    await home.page.keyboard.press('ArrowDown');
    assert.equal(await covered(), false, `${width} px: ${await home.focused()} is under the picks bar`);
  }
  const header = home.page.locator('h3').first();
  await home.page.locator('main').evaluate((main) => { main.scrollTop = 420; });
  const filters = (await home.page.locator('.filters').boundingBox())!, stuck = (await header.boundingBox())!;
  assert.ok(Math.abs(stuck.y - filters.y - filters.height) <= 1, 'the header sticks under the filters');
  await home.shot(`stuck-${width}`);
  await header.getByRole('button').click();
  await home.page.waitForTimeout(100);
  assert.ok(Math.abs((await header.boundingBox())!.y - stuck.y) <= 1, 'closed from there, it stays where it was');
  await home.end();
}
ok('no row under a stuck header or the picks bar');
{
  const home = await open(homeFixture(0));
  assert.match(await home.page.locator('main').innerText(), /No exercises yet/);
  await home.send({ type: 'data', data: busy(200) });
  await home.page.locator('main section').first().waitFor();
  assert.doesNotMatch(await home.page.locator('main').innerText(), /No exercise/, 'closed topics are not an empty list');
  await home.end();
  ok('the empty messages show only when they are true');
}
for (const [theme, width] of [['dark', 1000], ['light', 1000], ['high-contrast', 1000], ['dark', 400]] as const) {
  const home = await open(busy(60), { theme, width });
  await home.page.locator('li [data-stop]').nth(1).focus();
  assert.ok(await home.page.evaluate(() => document.querySelector('main')!.scrollWidth <= innerWidth), 'nothing sticks out');
  await home.shot(`${theme}-${width}`);
  await home.end();
}
ok('themes and 400 px');
