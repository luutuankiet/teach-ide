// Does the Map page of the exercise home run, under the page's content rule? `npm run build` first.
//   node --experimental-strip-types --no-warnings test/map.e2e.ts <folder for pictures>
import assert from 'node:assert/strict';
import path from 'node:path';
import { homePage } from '../src/home/page.ts';
import { homeFixture } from './home-fixture.ts';
import { TOPIC_IDS } from './map-fixture.ts';
import { openPage } from './webview-harness.ts';

const pictures = process.argv[2];
const open = (count: number, opened: string[] = []) => openPage({ html: homePage, name: 'home', state: { page: 'map', pages: { map: { opened } } },
  answer: (message) => (message.type === 'ready' ? { type: 'data', data: homeFixture(count) } : null) });
type Opened = Awaited<ReturnType<typeof open>>;
const settle = (map: Opened) => map.page.waitForTimeout(1500);
const view = (map: Opened) => map.page.evaluate(() => (window as any).savedState.pages.map);
const pins = (map: Opened) => map.sent.findLast((message) => message.type === 'save')?.save.pins;

/** Items are drawn on a canvas: the pointer's shape tells where one is. From the bottom up: a fold mark sits above its item. */
async function findItem(map: Opened) {
  for (let y = 640; y > 60; y -= 6) for (let x = 340; x < 980; x += 12) {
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
await frameTimes(50);
await frameTimes(1000);
