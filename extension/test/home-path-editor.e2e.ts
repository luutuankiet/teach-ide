// In a real editor: find an exercise, right-click, Show on Map, pick related ones, save a focus session. Also the topics and the sidebar menu.
// Usage: node --experimental-strip-types test/home-path-editor.e2e.ts <editor folder> <vsix> <scratch folder> <screenshot folder>
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Frame } from 'playwright-core';
import { openEditor, openList, until } from './editor.ts';

const [app, vsix, scratch, shots] = process.argv.slice(2).map((p) => path.resolve(p));
const TOPICS = {
  loops: ['count-up', 'early-stop', 'nested-loops', 'skip-a-turn', 'loop-with-else', 'walk-two-lists', 'sum-of-squares', 'countdown'],
  strings: ['split-a-line', 'join-words', 'trim-spaces', 'find-a-word', 'reverse-text', 'count-letters', 'pad-numbers', 'replace-once'],
  dictionaries: ['count-words', 'group-by-key', 'merge-two', 'default-values', 'invert-a-map', 'nested-lookup', 'sort-by-value', 'remove-a-key'],
  joins: ['inner-join', 'left-join', 'anti-join', 'self-join', 'join-on-dates', 'fan-out', 'cross-join', 'semi-join'],
  windows: ['row-number', 'running-total', 'lag-and-lead', 'top-per-group', 'moving-average', 'first-value', 'gaps-in-days', 'share-of-total'],
};
/** Where each topic sits on the Map. The others stay under "Not placed yet". */
const SKILLS: Record<string, string> = { joins: 'de.sql.joins', windows: 'de.sql.window-functions' };
const settings = { 'security.workspace.trust.enabled': false, 'git.enabled': false, 'chat.disableAIFeatures': true, 'window.menuStyle': 'custom', 'window.dialogStyle': 'custom',
  'teachIde.reopenWindow': false, 'workbench.startupEditor': 'none', 'workbench.colorTheme': 'Default Dark Modern' };
const home = path.join(scratch, 'home'), own = path.join(home, 'practice'), workspace = path.join(scratch, 'shop'), focusFile = path.join(own, 'config/map/focus.json');
const ROW = 'main li[data-dir]';

rmSync(scratch, { recursive: true, force: true });
for (const dir of [shots, path.join(own, 'config'), workspace]) mkdirSync(dir, { recursive: true });
for (const [topic, names] of Object.entries(TOPICS)) {
  names.forEach((name, n) => {
    const dir = path.join(workspace, 'teaching-exercises', topic, `${String(n + 1).padStart(2, '0')}-${name}`);
    mkdirSync(path.join(dir, '.grade'), { recursive: true });
    writeFileSync(path.join(dir, 'ex.py'), 'pass\n');
    writeFileSync(path.join(dir, '.grade/lesson.json'), JSON.stringify({ difficulty: ['intro', 'core', 'stretch'][n % 3], pattern: `${topic}: ${name.replaceAll('-', ' ')}`, skills: SKILLS[topic] ? [SKILLS[topic]] : [] }));
    if (n % 3 === 0) writeFileSync(path.join(dir, '.grade/attempts.jsonl'), `${JSON.stringify({ ts: new Date().toISOString(), eid: `a${n}`, event: 'graded', verdict: n % 2 ? 'retry' : 'pass' })}\n`);
  });
}

const e = await openEditor({ app, vsix, dir: scratch, workspace, settings, env: { HOME: home, XDG_CONFIG_HOME: path.join(home, '.config'), GH_MD_EDITOR_HOME: own } });
const shot = async (name: string) => {
  await e.page.mouse.move(720, 896); // the empty part of the status bar, so no tooltip covers the picture
  await e.page.waitForTimeout(600);
  await e.shot(path.join(shots, `${name}.png`));
};
/** The page of the home, or nothing while no home tab is open. */
const findHome = async (): Promise<Frame | undefined> => {
  for (const frame of e.page.frames()) if (await frame.$('nav[aria-label=Pages]').catch(() => null)) return frame;
};
/** The id an exercise must have in the saved file, from the title on screen. */
function idOf(title: string): string {
  const slug = title.toLowerCase().replaceAll(' ', '-');
  for (const [topic, names] of Object.entries(TOPICS)) {
    const n = names.findIndex((name) => slug.endsWith(name));
    if (n >= 0) return `ex:${topic}/${String(n + 1).padStart(2, '0')}-${names[n]}`;
  }
  throw new Error(`no exercise is called ${title}`);
}
const sessions = () => (existsSync(focusFile) ? Object.values(JSON.parse(readFileSync(focusFile, 'utf8')).sessions) as { items: string[] }[] : []);
const treeRow = (name: RegExp) => e.page.locator('.part.sidebar .monaco-list-row', { hasText: name }).first();
async function treeMenu(name: RegExp, entry: string) {
  await treeRow(name).click({ button: 'right' });
  const item = e.page.locator('.context-view .action-item, .monaco-menu .action-item').filter({ hasText: new RegExp(`^${entry}`) }).first();
  await item.waitFor({ timeout: 10_000 });
  // A menu of VS Code ignores the mouse for its first 100 ms, so that the click that opened it chooses nothing. No person is that fast.
  await e.page.waitForTimeout(200);
}
const clickEntry = (entry: string) => e.page.locator('.monaco-menu .action-item').filter({ hasText: new RegExp(`^${entry}`) }).first().click();

try {
  await openList(e.page);
  await treeRow(/loops/i).waitFor({ timeout: 40_000 });
  if (!await treeRow(/early.stop/i).isVisible()) await treeRow(/loops/i).click();
  await treeRow(/early.stop/i).waitFor({ timeout: 10_000 });

  assert.equal(await findHome(), undefined, 'no home tab yet');
  await treeMenu(/early.stop/i, 'Show on Map');
  await shot('sidebar-menu');
  await clickEntry('Show on Map');
  const frame = await until('the home', findHome, 40_000);
  const card = frame.getByRole('region', { name: 'Selected item' }), bar = frame.getByRole('group', { name: 'Picked exercises' });
  await until('the exercise on the Map', async () => /early.stop/i.test(await card.locator('h2').innerText().catch(() => '')), 30_000);
  console.log('ok: the sidebar menu shows an exercise on the Map, with no home tab open before');

  await frame.locator('nav').getByRole('button', { name: 'Exercises', exact: true }).click();
  await frame.locator('main section').first().waitFor();
  assert.equal(await frame.locator(ROW).count(), 0, '40 exercises start with closed topics');
  await shot('topics-closed');
  await frame.locator('main section h3 button').first().click();
  assert.equal(await frame.locator(ROW).count(), 8, 'one topic opens');
  await shot('one-topic-open');
  await frame.getByRole('button', { name: 'Expand all' }).click();
  assert.equal(await frame.locator(ROW).count(), 40);
  const heights = await frame.locator(ROW).evaluateAll((rows) => rows.map((row) => Math.round(row.getBoundingClientRect().height)));
  assert.ok(Math.max(...heights) <= 60, `the tallest row is ${Math.max(...heights)}px`);
  await frame.locator(ROW).nth(3).click({ button: 'right' });
  assert.equal(await frame.getByRole('menuitem', { name: 'Show on Map' }).count(), 1);
  await shot('list-menu');
  await e.page.keyboard.press('Escape');
  console.log('ok: topics open and close, the tallest row is', Math.max(...heights), 'px, and a row has our menu');

  const field = frame.getByRole('combobox', { name: /^Search/ });
  await field.fill('join');
  const options = frame.locator('.box').getByRole('option');
  await options.first().waitFor();
  const found = (kind: string) => options.filter({ has: frame.locator('.kind', { hasText: new RegExp(`^${kind}`) }) }).first();
  await found('Skill').click({ button: 'right' });
  assert.deepEqual(await frame.getByRole('menuitem').allInnerTexts(), ['Open', 'Show on Map'], 'a skill has a menu too');
  assert.ok(await options.count(), 'the results stay');
  await e.page.keyboard.press('Escape');
  const title = await found('Exercise').locator('b').innerText();
  await found('Exercise').click({ button: 'right' });
  await shot('search-menu');
  await frame.getByRole('menuitem', { name: 'Show on Map' }).click();
  await until('the found exercise on the Map', async () => await card.locator('h2').innerText().catch(() => '') === title, 20_000);
  await frame.locator('canvas').focus();
  await e.page.keyboard.press('x');
  await until('one pick', async () => /1 exercise picked/.test(await bar.innerText()));
  let second = '';
  for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowRight', 'ArrowRight']) {
    await e.page.keyboard.press(key);
    await e.page.waitForTimeout(300);
    second = await card.locator('h2').innerText();
    if (second === title || !/^Exercise/.test(await card.locator('header .dim').innerText())) continue;
    await e.page.keyboard.press('x');
    break;
  }
  await until('two picks', async () => /2 exercises picked/.test(await bar.innerText()));
  // More room for the picture: without the chat pane, and the Map moved to the right, so no name is cut by its edge.
  await e.command('View: Toggle Secondary Side Bar Visibility');
  await e.page.waitForTimeout(500);
  const area = (await frame.locator('canvas').boundingBox())!;
  await e.page.mouse.move(area.x + 60, area.y + area.height * 0.7);
  await e.page.mouse.down();
  await e.page.mouse.move(area.x + 210, area.y + area.height * 0.7, { steps: 8 });
  await e.page.mouse.up();
  assert.match(await bar.innerText(), /2 exercises picked/, 'moving the Map keeps the picks');
  await shot('map-picks');
  assert.deepEqual(sessions(), [], 'nothing is saved before the button');
  await bar.getByRole('button', { name: 'Start a new session' }).click();
  await until('the session on disk', async () => sessions().length === 1, 15_000);
  const [{ items }] = sessions();
  assert.deepEqual(items, [idOf(title), idOf(second)], 'the session has the found exercise and the picked one');
  console.log(`ok: from "${title}" in the search to a saved session with`, JSON.stringify(items));
  await e.page.waitForTimeout(800);
  await shot('session-saved');

  await treeMenu(/count.up/i, 'Pick');
  await clickEntry('Pick');
  await until('the pick from the sidebar', async () => /1 exercise picked/.test(await frame.locator('body').innerText()), 15_000);
  await treeMenu(/skip.a.turn/i, 'Mark Done');
  await clickEntry('Mark Done');
  const attempts = path.join(workspace, 'teaching-exercises/loops/04-skip-a-turn/.grade/attempts.jsonl');
  await until('the mark on disk', async () => readFileSync(attempts, 'utf8').includes('manual-complete'), 15_000);
  console.log('ok: Pick and Mark done from the sidebar');
} catch (error) {
  await shot('fail').catch(() => {});
  throw error;
} finally { await e.close(); }
