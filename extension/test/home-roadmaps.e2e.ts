// Do the Roadmaps and Skills pages show what `teach` reports, and can they be used? `npm run build` first.
//   node --experimental-strip-types --no-warnings test/home-roadmaps.e2e.ts <folder for pictures>
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { HomeData } from '../src/home/data.ts';
import { readMessage } from '../src/home/messages.ts';
import { homePage } from '../src/home/page.ts';
import { bigRoadmap } from './big-roadmap.ts';
import { homeFixture } from './home-fixture.ts';
import { openPage, type ThemeName } from './webview-harness.ts';
// @ts-ignore: plain JS shared with the plugin
import { homeData } from '../../plugin/skills/teach-ide/scripts/home-data.mjs';
// @ts-ignore: plain JS shared with the plugin
import { inventLearner, put } from '../../plugin/tests/invented-learner.mjs';

const SCRIPTS = path.resolve(import.meta.dirname, '../../plugin/skills/teach-ide/scripts');
const pictures = process.argv[2];
const temp = fs.mkdtempSync(path.join(tmpdir(), 'home-roadmaps-'));
process.on('exit', () => fs.rmSync(temp, { recursive: true, force: true }));
const at = inventLearner(temp) as unknown as Record<'home' | 'config' | 'oven', string> & { dirs: Record<string, string> };
process.env.HOME = at.home;
process.env.XDG_CONFIG_HOME = path.dirname(at.config);
delete process.env.GH_MD_EDITOR_HOME;
const read = (): HomeData => JSON.parse(JSON.stringify(homeData([at.oven], { starterFile: path.join(SCRIPTS, 'skill-map.json') })));
const small = read();
put(path.join(at.config, 'roadmaps', 'roadmap-mill.json'), bigRoadmap());
const both = read();
assert.deepEqual(both.problems, []);

type Setup = { data?: HomeData; page?: 'roadmaps' | 'skills'; own?: unknown; theme?: ThemeName; width?: number };
async function open({ data = small, page = 'roadmaps', own = {}, theme, width = 1000 }: Setup = {}) {
  const home = await openPage({ html: homePage, name: 'home', theme, width, height: 800, state: { page, pages: { [page]: own } } });
  await home.send({ type: 'data', data });
  await home.page.locator('main h2').waitFor();
  await home.page.waitForTimeout(100);
  const step = (id: string) => home.page.locator(`.steps [data-id="${id}"]`);
  const focused = () => home.page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.id);
  const shot = async (name: string) => { if (pictures) await home.page.screenshot({ path: path.join(pictures, `${name}.png`) }); };
  const saved = () => home.page.evaluate((id) => (window as any).savedState.pages[id], page);
  const end = async () => {
    assert.ok(await home.page.evaluate(() => { const main = document.querySelector('main')!; return main.scrollWidth <= main.clientWidth && document.documentElement.scrollWidth <= innerWidth; }), 'nothing sticks out');
    assert.deepEqual(home.problems, []);
    for (const message of home.sent) assert.ok(readMessage(message), JSON.stringify(message));
    await home.close();
  };
  return { ...home, step, focused, shot, saved, end, button: (name: string | RegExp) => home.page.getByRole('button', { name }), text: () => home.page.locator('main').innerText() };
}
type Open = Awaited<ReturnType<typeof open>>;
const ok = (what: string) => console.log(`ok: ${what}`);

/** What the page says about each step, by its id. */
const shownStates = (home: Open) => home.page.locator('.steps [data-id]').evaluateAll((all) => Object.fromEntries(all.map((one) =>
  [(one as HTMLElement).dataset.id, (one.querySelector('.hidden, small')!.textContent ?? '').split(',')[0].trim()])));
/** What `teach` says, asked for one step at a time. */
function reported(ids: string[]) {
  return Object.fromEntries(ids.map((id) => {
    const { stdout, stderr } = spawnSync(path.join(SCRIPTS, 'teach'), ['brief', '--node', id], { cwd: at.oven, encoding: 'utf8' });
    const state = /^\S+ \[(\w+)\]/.exec(stdout)?.[1];
    assert.ok(state, `${id}: ${stdout} ${stderr}`);
    return [id, state];
  }));
}
const bakery = small.roadmaps[0].nodes.map(({ id }) => id);

{
  const truth = reported(bakery);
  assert.deepEqual([...new Set(Object.values(truth))].sort(), ['claimed', 'learning', 'new', 'passed', 'skip', 'solid']);
  const home = await open();
  assert.deepEqual(await shownStates(home), truth);
  await home.button('Outline').click();
  assert.deepEqual(await shownStates(home), truth);
  await home.end();
  const skills = await open({ page: 'skills' });
  const seen = await shownStates(skills);
  assert.equal(Object.keys(seen).length, small.skillMap!.nodes.length);
  assert.deepEqual(seen, reported(Object.keys(seen)));
  await skills.end();
  ok(`all six states, and ${bakery.length} steps and ${Object.keys(seen).length} skills say what teach says`);
}
{
  const home = await open({ data: both });
  assert.equal(await home.button(/^Bakery/).getAttribute('aria-pressed'), 'true');
  assert.match(await home.button(/^Bakery/).innerText(), /2 of 5 steps passed/);
  await home.button(/^Mill/).click();
  assert.equal(await home.page.locator('.steps [data-id]').count(), 150);
  await home.button('Outline').click();
  assert.equal(await home.page.locator('.steps [data-id]').count(), 150);
  await home.step('mill.p9.t3.s2').click();
  assert.deepEqual(await home.saved(), { roadmap: 'mill', open: 'mill.p9.t3.s2', mode: 'outline' });
  const kept = await home.saved();
  await home.end();
  const again = await open({ data: both, own: kept });
  assert.equal(await again.button(/^Mill/).getAttribute('aria-pressed'), 'true');
  assert.equal(await again.step('mill.p9.t3.s2').getAttribute('aria-expanded'), 'true');
  await again.end();
  const drawn = await open({ data: both, own: { ...kept, mode: 'graph' }, width: 400 });
  assert.ok(await drawn.step('mill.p9.t3.s2').evaluate((el) => {
    const step = el.getBoundingClientRect(), box = el.closest('.scroll')!.getBoundingClientRect();
    return step.left >= box.left && step.right <= box.right && step.top >= box.top && step.bottom <= box.bottom;
  }), 'the graph starts at the open step');
  await drawn.end();
  const odd = await open({ data: both, own: { roadmap: 7, open: ['x'], mode: 'cube' } });
  assert.equal(await odd.button('Graph').getAttribute('aria-pressed'), 'true');
  await odd.end();
  const gone = await open({ data: both, own: { roadmap: 'burnt', open: 'burnt.x' } });
  assert.equal(await gone.button(/^Bakery/).getAttribute('aria-pressed'), 'true');
  await gone.end();
  ok('choosing a roadmap with 150 steps; the choice is kept, and one that is not valid is ignored');
}
{
  const home = await open();
  await home.step('bakery.heat').click();
  const detail = home.page.getByRole('region', { name: 'heat' });
  assert.match(await detail.innerText(), /learning[^]*Learn first[^]*dough[^]*solid[^]*in progress/);
  await detail.locator('li button').last().click();
  assert.deepEqual(home.sent.findLast((m) => m.type !== 'view'), { type: 'exercise', action: 'open', dir: at.dirs.trying });
  await detail.getByRole('button', { name: 'dough' }).click();
  assert.equal(await home.page.getByRole('region', { name: 'dough' }).locator('li').count(), 3);
  assert.equal(await home.focused(), 'bakery.dough');
  await home.button('Close').click();
  assert.equal(await home.page.locator('main section').count(), 0);
  await home.end();
  ok('the detail of a step, its exercises and the steps before it');
}
for (const refused of [false, true]) {
  const home = await open();
  await home.page.evaluate((no) => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { if (no) throw new Error('no'); (window as any).copied = text; } } });
  }, refused);
  await home.step('bakery.crust').click();
  await home.button(/^Copy a prompt/).click();
  const field = home.page.getByLabel('Prompt for Claude');
  if (refused) {
    await home.page.getByText('Could not copy').waitFor();
    assert.ok(await field.isVisible());
    assert.equal(await field.evaluate((el: HTMLTextAreaElement) => document.activeElement === el && el.selectionEnd - el.selectionStart === el.value.length), true);
    await home.shot('copy-refused');
  } else {
    await home.page.getByText('Copied. Paste it').waitFor();
    assert.match(await home.page.evaluate(() => (window as any).copied), /Put "bakery\.crust" in `nodes`/);
  }
  await home.end();
}
ok('copying a prompt, and a clipboard that refuses');
{
  const home = await open();
  const { page } = home;
  const outlined = () => page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
  await home.button('Graph').focus();
  await page.keyboard.press('Tab');
  if (!(await home.focused())) await page.keyboard.press('Tab'); // Chromium also stops at a box that scrolls
  assert.equal(await home.focused(), 'bakery.basics');
  await page.keyboard.press('ArrowDown');
  assert.equal(await home.focused(), 'bakery.dough');
  assert.notEqual(await outlined(), 'none');
  await page.keyboard.press('Enter');
  await page.getByRole('region', { name: 'dough' }).waitFor();
  assert.equal(await home.focused(), 'bakery.dough');
  await home.shot('keyboard');
  // Everything after the graph's last box: the detail, its close button first.
  for (let n = 0; n < 12 && !(await page.evaluate(() => document.activeElement?.textContent === 'Close')); n++) await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Close');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('main section').count(), 0);
  assert.equal(await home.focused(), 'bakery.dough', 'the keyboard goes back to the step');
  await home.end();
  ok('the keyboard alone: into the graph, along it, open, close');
}
{
  const none = await open({ data: homeFixture(0) });
  assert.match(await none.text(), /no roadmap on this computer[^]*0\.205\.0/);
  await none.shot('none');
  await none.end();
  const torn = await open({ data: homeFixture(0, { roadmapStatus: { status: 'unreadable', message: 'The roadmaps cannot be read.' } }) });
  assert.match(await torn.text(), /cannot be read/);
  assert.doesNotMatch(await torn.text(), /You may not have made one/);
  await torn.end();
  const bare = await open({ page: 'skills', data: homeFixture(0, { skillMap: null as never, skillSource: 'none' }) });
  assert.match(await bare.text(), /no skill map/);
  await bare.end();
  ok('no roadmaps, roadmaps that cannot be read, no skill map');
}
const skill = small.skillMap!.nodes.find(({ aliases }) => aliases?.includes('se.testing.unit-tests'))!.id;
for (const [theme, width] of [['dark', 1000], ['light', 1000], ['high-contrast', 1000], ['dark', 400], ['light', 700]] as const) {
  const looks: [string, Setup][] = [
    ['graph', { own: { open: 'bakery.heat', mode: 'graph' } }], ['outline', { own: { open: 'bakery.heat', mode: 'outline' } }],
    ['big-graph', { data: both, own: { roadmap: 'mill', open: 'mill.p0.t3', mode: 'graph' } }], ['big-outline', { data: both, own: { roadmap: 'mill', mode: 'outline' } }],
    ['skills', { page: 'skills', own: { open: skill } }],
  ];
  for (const [name, setup] of looks) {
    const home = await open({ ...setup, theme, width });
    if (name === 'skills') await home.step(skill).scrollIntoViewIfNeeded();
    await home.shot(`${name}-${theme}-${width}`);
    await home.end();
  }
}
ok('dark, light, high contrast, 700 and 400 px');
