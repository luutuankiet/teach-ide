// Does the Map page of the exercise home run, under the page's content rule? `npm run build` first.
//   node --experimental-strip-types --no-warnings test/map.e2e.ts <folder for pictures>
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { changeMap } from '../src/home/map-writer.ts';
import { homePage } from '../src/home/page.ts';
import { homeFixture, practise } from './home-fixture.ts';
import { TOPIC_IDS } from './map-fixture.ts';
import { HEAT_INK } from '../src/lib/web/src/lib/map-marks.ts';
import { openPage } from './webview-harness.ts';

const pictures = process.argv[2];
const open = (count: number, opened: string[] = []) => openPage({ html: homePage, name: 'home', state: { page: 'map', pages: { map: { opened } } },
  answer: (message) => (message.type === 'ready' ? { type: 'data', data: homeFixture(count) } : null) });
type Opened = Awaited<ReturnType<typeof open>>;
const settle = (map: Opened) => map.page.waitForTimeout(1500);
const view = (map: Opened) => map.page.evaluate(() => (window as any).savedState.pages.map);
const pins = (map: Opened) => map.sent.findLast((message) => message.type === 'save')?.save.pins;

/** Items are drawn on a canvas: the pointer's shape tells where one is. From the bottom up: a fold mark sits above its item. */
async function findItem(map: Opened, other?: { x: number; y: number }) {
  for (let y = 640; y > 60; y -= 6) for (let x = 340; x < 980; x += 12) {
    if (other && Math.hypot(x - other.x, y - other.y) < 60) continue;
    await map.page.mouse.move(x, y);
    if (await map.page.evaluate(() => document.querySelector('canvas')!.style.cursor) === 'pointer') return { x, y };
  }
  throw new Error('no item under the pointer');
}
const background = (map: Opened) => map.page.evaluate(() => [...document.querySelector('canvas')!.getContext('2d')!.getImageData(3, 3, 1, 1).data].slice(0, 3));

/** Time between frames while the reader drags the whole map around. */
async function frameTimes(count: number) {
  const map = await open(count, TOPIC_IDS);
  await settle(map);
  await map.page.evaluate(() => {
    const times: number[] = (window as any).frames_ = [];
    let before = performance.now();
    const next = (now: number) => { times.push(now - before); before = now; requestAnimationFrame(next); };
    requestAnimationFrame(next);
  });
  const before = (await view(map)).place;
  await map.page.mouse.move(990, 80);
  await map.page.mouse.down();
  for (let n = 0; n < 120; n++) await map.page.mouse.move(990 - n * 2, 80 + n);
  await map.page.mouse.up();
  const times = (await map.page.evaluate(() => (window as any).frames_ as number[])).slice(2).sort((a, b) => a - b);
  await settle(map);
  assert.notDeepEqual((await view(map)).place, before, 'the drag moved the map');
  assert.deepEqual(map.problems, []);
  if (pictures) await map.page.screenshot({ path: path.join(pictures, `map-${count}.png`) });
  await map.close();
  console.log(`${count} exercises: ${times.length} frames, middle ${times[times.length >> 1].toFixed(1)} ms, 95% under ${times[Math.floor(times.length * 0.95)].toFixed(1)} ms`);
}

const map = await open(50);
try {
  await settle(map);
  assert.deepEqual(map.problems, []);
  console.log('ok: opens with no errors and no content rule violations');
  if (pictures) await map.page.screenshot({ path: path.join(pictures, 'map-dark.png') });

  const item = await findItem(map);
  await map.page.mouse.click(item.x, item.y);
  await map.page.waitForTimeout(800);
  assert.ok((await view(map)).selected, 'a click selects an item');
  console.log('ok: a click selects', (await view(map)).selected);

  await map.page.keyboard.press('x');
  await map.page.waitForTimeout(200);
  assert.ok((await view(map)).picked.length, 'x picks');
  console.log('ok: x picks', (await view(map)).picked.length, 'exercises');

  const from = await findItem(map);
  await map.page.mouse.move(from.x, from.y);
  await map.page.mouse.down();
  await map.page.mouse.move(from.x + 70, from.y - 50, { steps: 8 });
  await map.page.mouse.up();
  await map.page.waitForTimeout(200);
  assert.ok(Object.keys(pins(map) ?? {}).length, 'a drag sends pins');
  console.log('ok: a drag sends pins', JSON.stringify(pins(map)));

  await map.page.getByRole('button', { name: /Legend/ }).click();
  assert.equal((await view(map)).legendOpen, true);
  assert.deepEqual(await background(map), [31, 31, 31]);
  await map.theme('light');
  await map.page.waitForTimeout(300);
  assert.deepEqual(await background(map), [255, 255, 255]);
  console.log('ok: a theme change redraws the canvas');
  if (pictures) await map.page.screenshot({ path: path.join(pictures, 'map-light.png') });
  assert.deepEqual(map.problems, []);

  await map.page.evaluate(() => { const script = document.createElement('script'); script.textContent = 'window.bad = 1'; document.body.append(script); });
  await map.page.waitForTimeout(100);
  assert.ok([...map.problems].some((line: string) => line.startsWith('blocked: script-src')), 'a forbidden script is reported');
  console.log('ok: a script without the nonce is blocked and reported');
} finally { await map.close(); }
// ---------- moves saved in a real file, in a temporary folder

process.env.GH_MD_EDITOR_HOME = mkdtempSync(path.join(tmpdir(), 'teach-ide-map-page-'));
const stateFile = path.join(process.env.GH_MD_EDITOR_HOME, 'config', 'map', 'state.json');
const savedPins = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')).pins : {});
type Start = { map?: Record<string, unknown>; count?: number; width?: number; here?: number; practised?: boolean };

/** The page with an extension that saves as the real one does, only slower. */
async function openSaving({ map: kept = {}, count = 50, width = 1000, here, practised = false }: Start = {}) {
  const data = () => {
    const all = homeFixture(count, { mapState: { version: 1, pins: savedPins(), settings: {}, overrides: { version: 1, remove: [], main: {} } } as any });
    if (practised) practise(all.exercises);
    if (here !== undefined) all.exercises[here].last = '2026-01-02T00:00:00Z';
    return { type: 'data', data: all };
  };
  const opened = await openPage({ html: homePage, name: 'home', width, state: { page: 'map', pages: { map: kept } }, answer: async (message) => {
    if (message.type === 'ready') return data();
    if (message.type !== 'save') return null;
    try { await changeMap(message.save); } catch (error) { return { type: 'pinsRefused', pins: message.save.pins, message: (error as Error).message }; }
    await new Promise((done) => { setTimeout(done, 400); });
    return data();
  } });
  await settle(opened);
  return opened;
}
async function drag(on: Opened, from: { x: number; y: number }, dx: number, dy: number) {
  await on.page.mouse.move(from.x, from.y);
  await on.page.mouse.down();
  await on.page.mouse.move(from.x + dx, from.y + dy, { steps: 6 });
  await on.page.mouse.up();
  return { x: from.x + dx, y: from.y + dy };
}
const saves = (on: Opened) => on.sent.filter((message) => message.type === 'save').map((message) => message.save.pins);
const isOnCanvas = (on: Opened) => on.page.evaluate(() => document.activeElement?.tagName === 'CANVAS');
const cardOf = (on: Opened) => on.page.getByRole('region', { name: 'Selected item' });
const button = (on: Opened, name: string) => on.page.getByRole('button', { name, exact: true });
async function check(name: string, start: Start, run: (on: Opened) => Promise<void>) {
  rmSync(stateFile, { force: true });
  const on = await openSaving(start);
  try { await run(on); assert.deepEqual(on.problems, []); } finally { await on.close(); }
  console.log(`ok: ${name}`);
}

await check('two quick drags of one item both land, and the file has the last place', {}, async (on) => {
  const middle = await drag(on, await findItem(on), 60, -40);
  await drag(on, middle, 40, -30);
  await on.page.waitForTimeout(1500);
  const [first, second, ...more] = saves(on);
  assert.deepEqual([more.length, Object.keys(second)], [0, Object.keys(first)]);
  assert.notDeepEqual(first, second);
  assert.deepEqual(savedPins(), second);
});

await check('two quick drags of two items both land', {}, async (on) => {
  const one = await findItem(on), two = await findItem(on, one);
  await drag(on, one, 60, -40);
  const start = Date.now();
  await drag(on, two, 40, -30);
  assert.ok(Date.now() - start < 400, 'the second drag ends before the page hears of the first save');
  await on.page.waitForTimeout(1800);
  const [first, second, ...more] = saves(on);
  assert.deepEqual([more.length, new Set([first, second].flatMap(Object.keys)).size], [0, 2]);
  assert.deepEqual(savedPins(), { ...first, ...second });
});

await check('reset positions asks first', {}, async (on) => {
  await drag(on, await findItem(on), 60, -40);
  await on.page.waitForTimeout(800);
  await button(on, 'Reset positions').click();
  await button(on, 'Cancel').click();
  assert.equal(saves(on).length, 1);
  await button(on, 'Reset positions').click();
  await button(on, 'Reset all').click();
  await on.page.waitForTimeout(800);
  assert.deepEqual([savedPins(), await button(on, 'Reset positions').count()], [{}, 0]);
});

await check('a refused drag goes back and says why', {}, async (on) => {
  mkdirSync(path.dirname(stateFile), { recursive: true });
  writeFileSync(stateFile, 'broken');
  const from = await findItem(on);
  const cursorAt = async ({ x, y }: { x: number; y: number }) => { await on.page.mouse.move(x, y); return on.page.evaluate(() => document.querySelector('canvas')!.style.cursor); };
  const to = await drag(on, from, 0, -70);
  await on.page.waitForTimeout(1500);
  assert.match(await on.page.getByRole('status').innerText(), /was not kept.*not valid JSON/);
  assert.deepEqual([await cursorAt(from), await cursorAt(to) === 'pointer'], ['pointer', false]);
  assert.equal(await button(on, 'Reset positions').count(), 0);
});

await check('Enter goes to the item card, Escape goes back, Tab leaves the map', { map: { selected: 'skills.topic-1' } }, async (on) => {
  assert.equal(await cardOf(on).getByRole('heading', { level: 2 }).innerText(), 'Topic 1');
  await on.page.focus('canvas');
  await on.page.keyboard.press('Enter');
  assert.ok(await cardOf(on).evaluate((card) => card.contains(document.activeElement)));
  await on.page.keyboard.press('Escape');
  assert.ok(await isOnCanvas(on));
  await on.page.keyboard.press('Tab');
  assert.equal(await isOnCanvas(on), false);
});

await check('Space opens and closes a branch', { map: { selected: 'skills.topic-1' } }, async (on) => {
  await on.page.focus('canvas');
  await on.page.keyboard.press('Space');
  await on.page.waitForTimeout(700);
  assert.deepEqual((await view(on)).opened, ['skills.topic-1']);
  await on.page.keyboard.press('Space');
  await on.page.waitForTimeout(700);
  assert.deepEqual((await view(on)).opened, []);
});

await check('hide done leaves out a finished exercise', { map: { selected: 'skills.topic-0', opened: ['skills.topic-0'] } }, async (on) => {
  const firstChild = async () => { await on.page.focus('canvas'); await on.page.keyboard.press('ArrowDown'); return (await view(on)).selected; };
  const isDone = (id: string) => Number(id.split('-').at(-1)) % 4 === 0;
  await on.page.getByLabel('Hide done').check();
  await on.page.waitForTimeout(700);
  assert.equal((await view(on)).hideDone, true);
  const seen = new Set([await firstChild()]);
  for (let n = 0; n < 6; n++) { await on.page.keyboard.press('ArrowRight'); seen.add((await view(on)).selected); }
  assert.deepEqual([[...seen].some(isDone), seen.size], [false, 2]); // 10 and 30 are open; 0, 20 and 40 are done
});

for (const [name, here, hideDone] of [['in a closed branch', 1, false], ['hidden as done', 0, true], ['far down a long branch', 991, false]] as const) {
  await check(`You are here, ${name}`, { here, count: here > 50 ? 1000 : 50, map: { hideDone } }, async (on) => {
    await button(on, 'You are here').first().click();
    await on.page.waitForTimeout(1200);
    assert.equal(await button(on, 'You are here').count(), 1, 'it is inside the view');
    await on.page.focus('canvas');
    await on.page.keyboard.press('ArrowDown'); // with nothing selected this goes to the reader's own exercise, if it is drawn
    assert.equal((await view(on)).selected, `ex:topic-${here % 10}/exercise-${here}`);
  });
}

await check('a long branch shows 60 more', { count: 1000, map: { selected: 'skills.topic-1', opened: ['skills.topic-1'] } }, async (on) => {
  await on.page.focus('canvas');
  const lastOfBranch = async () => { await on.page.keyboard.press('ArrowDown'); await on.page.keyboard.press('ArrowLeft'); return (await view(on)).selected; };
  const before = await lastOfBranch();
  await on.page.keyboard.press('ArrowRight'); // onto the "60 more" mark, which draws more of the branch
  await on.page.waitForTimeout(900);
  await on.page.keyboard.press('ArrowRight');
  assert.deepEqual([before, (await view(on)).selected], ['ex:topic-1/exercise-391', 'ex:topic-1/exercise-401']);
});

/** How many points of the canvas have one of the practice colours. */
const heatOf = (on: Opened) => on.page.evaluate((inks) => {
  const canvas = document.querySelector('canvas')!, { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
  const wanted = new Set(inks.map((ink) => parseInt(ink.slice(1), 16)));
  let found = 0;
  for (let at = 0; at < data.length; at += 4) found += Number(wanted.has((data[at] << 16) | (data[at + 1] << 8) | data[at + 2]));
  return found;
}, HEAT_INK.dark);
await check('practice colours go on and off, are kept, and the legend and the card explain them', { practised: true, map: { selected: 'skills.topic-1', legendOpen: true } }, async (on) => {
  const words = on.page.getByText('Recent practice, last 12 weeks'), line = cardOf(on).getByText(/^Practice in the last 12 weeks: \d+ tr/);
  const shown = async () => [await heatOf(on) > 20, await words.count(), await line.count(), (await view(on)).practice];
  assert.deepEqual((await shown()).slice(0, 3), [false, 0, 0]);
  await on.page.getByLabel('Practice colours').check();
  await on.page.waitForTimeout(400);
  assert.deepEqual(await shown(), [true, 1, 1, true]);
  await on.page.getByLabel('Practice colours').uncheck();
  await on.page.waitForTimeout(400);
  assert.deepEqual(await shown(), [false, 0, 0, false]);
});
await check('practice colours are on after a reload', { practised: true, map: { practice: true } }, async (on) => {
  assert.ok(await on.page.getByLabel('Practice colours').isChecked());
  assert.ok(await heatOf(on) > 20);
});
await check('the legend names only what this page draws', { map: { legendOpen: true } }, async (on) => {
  const text = await on.page.locator('.legend').innerText();
  assert.doesNotMatch(text, /Orange|Blue|With Focus on|Principle|Not placed yet/);
  assert.match(text, /Exercise/);
});

let place: any;
await check('the place of the map is kept', {}, async (on) => {
  await on.page.mouse.move(500, 300);
  await on.page.mouse.wheel(0, -300);
  await settle(on);
  place = (await view(on)).place;
  assert.ok(place.k > 0);
});
await check('and comes back after a reload', { map: { place } }, async (on) => {
  const now = (await view(on)).place;
  for (const key of ['k', 'x', 'y']) assert.ok(Math.abs(now[key] - place[key]) < 1, `${key}: ${now[key]}, was ${place[key]}`);
  const other = await openSaving();
  assert.notDeepEqual((await view(other)).place, now, 'the place differs from the one of a new map');
  await other.close();
});

await check('at 400 px a message does not cover the card', { width: 400, map: { selected: 'skills.topic-1' } }, async (on) => {
  await on.send({ type: 'pinsRefused', pins: {}, message: 'Another program is saving this file. Nothing was saved. Try again.' });
  await on.page.waitForTimeout(200);
  const said = (await on.page.getByRole('status').boundingBox())!, card = (await cardOf(on).boundingBox())!;
  const legend = (await on.page.getByRole('button', { name: /Legend/ }).boundingBox())!;
  assert.ok(said.height > 0 && said.y + said.height <= legend.y && legend.y + legend.height <= card.y, JSON.stringify({ said, legend, card }));
  if (pictures) await on.page.screenshot({ path: path.join(pictures, 'map-400.png') });
});
rmSync(process.env.GH_MD_EDITOR_HOME, { recursive: true });

await frameTimes(50);
await frameTimes(1000);
