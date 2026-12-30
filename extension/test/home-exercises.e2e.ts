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
async function open(data: HomeData, { state, theme, width }: { state?: unknown; theme?: ThemeName; width?: number } = {}) {
  const home = await openPage({ html: homePage, name: 'home', state, theme, width });
  await home.send({ type: 'data', data });
  await home.page.locator('main section').first().waitFor();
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
  const rows = await home.rows.count();
  await home.end();
  const again = await open(busy(60), { state });
  await again.page.waitForTimeout(100);
  assert.deepEqual([await again.rows.count(), await again.page.locator('main').evaluate((main) => main.scrollTop)], [rows, 150]);
  await again.end();
  ok('filters, keys, and a reload brings back filters, folds and scroll');
}
{
  const home = await open(busy(1000));
  const time = (act: string) => home.page.evaluate(async (what) => {
    const from = performance.now(), field = document.querySelector<HTMLInputElement>('.filters input')!;
    if (what === 'fold') [...document.querySelectorAll<HTMLElement>('.filters button')].at(-1)!.click();
    else { field.value = what; field.dispatchEvent(new Event('input', { bubbles: true })); }
    await new Promise((done) => { requestAnimationFrame(() => setTimeout(done)); });
    return Math.round(performance.now() - from);
  }, act);
  const times = { filter: await time('9'), clear: await time(''), fold: await time('fold'), unfold: await time('fold') };
  assert.equal(await home.rows.count(), 1000);
  console.log('1000 exercises, ms:', JSON.stringify(times));
  for (const [what, ms] of Object.entries(times)) assert.ok(ms < 1000, `${what} took ${ms} ms`);
  await home.end();
  ok('1000 exercises');
}
for (const [theme, width] of [['dark', 1000], ['light', 1000], ['high-contrast', 1000], ['dark', 400]] as const) {
  const home = await open(busy(60), { theme, width });
  await home.page.locator('li [data-stop]').nth(1).focus();
  assert.ok(await home.page.evaluate(() => document.querySelector('main')!.scrollWidth <= innerWidth), 'nothing sticks out');
  await home.shot(`${theme}-${width}`);
  await home.end();
}
ok('themes and 400 px');
