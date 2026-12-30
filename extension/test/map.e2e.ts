// Does the learning map run in a webview page, under the page's content rule? `npm run build` first.
//   node --experimental-strip-types --no-warnings test/map.e2e.ts <folder for pictures>
import assert from 'node:assert/strict';
import path from 'node:path';
import { mapPage } from '../src/map-page.ts';
import { mapInput } from './map-fixture.ts';
import { openPage } from './webview-harness.ts';

const pictures = process.argv[2];
const open = (count: number) => openPage({ html: mapPage, name: 'map', answer: (message) => ('ready' in message ? { input: mapInput(count) } : null) });
type Opened = Awaited<ReturnType<typeof open>>;
const settle = (map: Opened) => map.page.waitForTimeout(1500);
const last = (map: Opened, key: string) => map.sent.findLast((message) => key in message)?.[key];

/** Items are drawn on a canvas: the pointer's shape tells where one is. */
async function findItems(map: Opened, wanted: number) {
  const found: { x: number; y: number }[] = [];
  for (let y = 60; y < 640 && found.length < wanted; y += 12) for (let x = 340; x < 980 && found.length < wanted; x += 12) {
    await map.page.mouse.move(x, y);
    const cursor = await map.page.evaluate(() => document.querySelector('canvas')!.style.cursor);
    if (cursor === 'pointer' && found.every((at) => Math.hypot(at.x - x, at.y - y) > 60)) found.push({ x, y });
  }
  assert.equal(found.length, wanted, 'not enough items under the pointer');
  return found;
}
const background = (map: Opened) => map.page.evaluate(() => [...document.querySelector('canvas')!.getContext('2d')!.getImageData(3, 3, 1, 1).data].slice(0, 3));

/** Time between frames while the reader drags the whole map around. */
async function frameTimes(count: number) {
  const map = await open(count);
  await settle(map);
  await map.page.evaluate(() => {
    const times: number[] = (window as any).frames_ = [];
    let before = performance.now();
    const next = (now: number) => { times.push(now - before); before = now; requestAnimationFrame(next); };
    requestAnimationFrame(next);
  });
  await map.page.mouse.move(990, 10);
  await map.page.mouse.down();
  for (let n = 0; n < 120; n++) await map.page.mouse.move(990 - n * 2, 10 + n);
  await map.page.mouse.up();
  const times = (await map.page.evaluate(() => (window as any).frames_ as number[])).slice(2).sort((a, b) => a - b);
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

  const [first] = await findItems(map, 1);
  await map.page.mouse.click(first.x, first.y);
  await map.page.waitForTimeout(800);
  assert.ok(last(map, 'selected'), 'a click selects an item');
  console.log('ok: a click selects', last(map, 'selected'));

  await map.page.keyboard.press('x');
  await map.page.waitForTimeout(200);
  assert.ok(last(map, 'picked')?.length, 'x picks');
  console.log('ok: x picks', last(map, 'picked').length, 'exercises');

  const [from] = await findItems(map, 1);
  await map.page.mouse.move(from.x, from.y);
  await map.page.mouse.down();
  await map.page.mouse.move(from.x + 70, from.y + 50, { steps: 8 });
  await map.page.mouse.up();
  await map.page.waitForTimeout(200);
  assert.ok(Object.keys(last(map, 'pins') ?? {}).length, 'a drag sends pins');
  console.log('ok: a drag sends pins', JSON.stringify(last(map, 'pins')));

  await map.page.getByRole('button', { name: /Legend/ }).click();
  assert.equal(last(map, 'legendOpen'), true);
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
