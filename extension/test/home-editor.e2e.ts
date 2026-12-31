// The exercise home in a real editor: the database thread, the files on disk, the file watchers and the reload.
// Usage: node --experimental-strip-types test/home-editor.e2e.ts <editor folder> <vsix> <scratch folder> <screenshot folder>
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Frame } from 'playwright-core';
import { openEditor, openList, until, type Editor } from './editor.ts';

const [app, vsix, scratch, shots] = process.argv.slice(2).map((p) => path.resolve(p));
const PAGES = ['Exercises', 'Map', 'Roadmaps', 'Skills', 'Focus'];
const THEMES = { dark: 'Default Dark Modern', light: 'Default Light Modern' };
const settings = { 'security.workspace.trust.enabled': false, 'git.enabled': false, 'chat.disableAIFeatures': true, 'window.dialogStyle': 'custom',
  'window.menuStyle': 'custom', 'teachIde.reopenWindow': false, 'workbench.startupEditor': 'none', 'workbench.colorTheme': THEMES.dark };
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const expect = (ok: unknown, what: string) => { if (!ok) throw new Error(what); };
const put = (file: string, text: string) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };
const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8'));

rmSync(scratch, { recursive: true, force: true });
mkdirSync(shots, { recursive: true });

/** One profile with its own learner folder. HOME, XDG_CONFIG_HOME and GH_MD_EDITOR_HOME all lead into it. */
function learner(name: string) {
  const dir = path.join(scratch, name), home = path.join(dir, 'home'), own = path.join(home, 'practice'), config = path.join(own, 'config'), workspace = path.join(dir, 'shop');
  mkdirSync(workspace, { recursive: true });
  mkdirSync(config, { recursive: true });
  return { dir, config, workspace, set: path.join(workspace, 'teaching-exercises'), focus: path.join(config, 'map/focus.json'), state: path.join(config, 'map/state.json'),
    start: () => openEditor({ app, vsix, dir, workspace, settings, env: { HOME: home, XDG_CONFIG_HOME: path.join(home, '.config'), GH_MD_EDITOR_HOME: own } }) };
}
type Learner = ReturnType<typeof learner>;

const attempt = (verdict: string, eid: string) => `${JSON.stringify({ ts: new Date().toISOString(), eid, event: 'graded', verdict })}\n`;
function addExercise(at: Learner, name: string, rows = '') {
  const dir = path.join(at.set, name);
  put(path.join(dir, 'ex.py'), 'pass\n');
  put(path.join(dir, '.grade/lesson.json'), JSON.stringify({ difficulty: 'core', pattern: 'A pattern' }));
  put(path.join(dir, '.grade/attempts.jsonl'), rows);
}

let failed = 0;
let e: Editor;
async function check(name: string, body: () => Promise<unknown>) {
  try { await body(); console.log(`PASS ${name}`); } catch (error) {
    failed++;
    console.log(`FAIL ${name}: ${String(error).split('\n')[0].slice(0, 260)}`);
    await e.shot(path.join(shots, `fail-${name.replace(/\W+/g, '-')}.png`)).catch(() => {});
  }
}
const shot = (name: string) => e.shot(path.join(shots, `${name}.png`));
/** The page of the home. It is found again each time: a reload makes a new one. */
const home = (): Promise<Frame> => until('the exercise home', async () => {
  for (const frame of e.page.frames()) if (await frame.$('nav[aria-label=Pages]').catch(() => null)) return frame;
}, 40_000);
async function go(page: string) {
  const frame = await home();
  await frame.locator('nav').getByRole('button', { name: page, exact: true }).click();
  await until(`the page ${page}`, async () => await openPage() === page);
  return frame;
}
const openPage = async () => (await home()).locator('nav [aria-current=page]').innerText();
const main = async () => (await home()).locator('main').innerText();
const sees = (words: string | RegExp, ms?: number) => until(`${words} on the page`, async () => (await main()).match(words), ms);
const activeTab = () => e.page.locator('.tab.active .label-name').first().innerText().catch(() => '');
const showHome = async () => { await e.command('Teach: Open Exercise Home'); await until('the home tab', async () => await activeTab() === 'Exercise Home'); };
/** The row of an exercise, by a word of its title. */
const row = async (name: string) => (await home()).locator('main').locator(':is(li, tr, [role=row], [data-id])', { hasText: name }).last();

function hostErrors(at: Learner): string[] {
  // VSCodium keeps its logs in the state folder of the person, not in the profile.
  const roots = ['data/logs', 'home/.local/state'].map((one) => path.join(at.dir, one)).filter(existsSync);
  const files = roots.flatMap((root) => readdirSync(root, { recursive: true }).map((file) => path.join(root, String(file))))
    .filter((file) => /(exthost|teach-ide)\.log$/i.test(file));
  expect(files.some((file) => file.endsWith('exthost.log')), 'no extension host log was found');
  const lines = files.flatMap((file) => readFileSync(file, 'utf8').split('\n'));
  return lines.filter((line) => /\[error\]|Exercise home/i.test(line) && /teach|home|worker|sqlite/i.test(line));
}

const at = learner('full');
addExercise(at, 'loops/01-count-up', attempt('pass', 'a1'));
addExercise(at, 'loops/02-early-stop', attempt('retry', 'a2'));
addExercise(at, 'strings/01-split');
cpSync(path.join(import.meta.dirname, 'fixtures/gh-md-editor-config'), at.config, { recursive: true });

e = await at.start();
try {
  await check('1 the title button opens the home', async () => {
    await openList(e.page);
    const title = e.page.locator('.part.sidebar .pane-header', { hasText: /Exercises/i }).first();
    await title.hover();
    await e.page.locator('.part.sidebar').getByRole('button', { name: 'Open Exercise Home' }).first().click();
    await sees(/count/i, 30_000);
    await e.command('View: Close Editor');
  });
  await check('1 the command opens the home', async () => { await showHome(); await sees(/count/i, 30_000); });
  await check('4 a new focus session reaches the file', async () => {
    const frame = await go('Focus');
    await frame.getByLabel('Name of a new session').fill('Loops this week');
    await frame.getByRole('button', { name: 'New session' }).click();
    await until('focus.json', () => Object.values(readJson(at.focus).sessions).some((one) => (one as { title: string }).title === 'Loops this week'));
    await frame.getByLabel('Add an exercise by title or topic').fill('split');
    await frame.getByRole('button', { name: /^Add: / }).first().click();
    await until('the item in focus.json', () => Object.values(readJson(at.focus).sessions).some((one) => (one as { items: string[] }).items.length === 1));
  });
  const words: Record<string, string | RegExp> = { Exercises: /count/i, Roadmaps: 'Python for data work', Skills: /python|sql|skill/i, Focus: /split/i };
  for (const [theme, label] of Object.entries(THEMES)) {
    await check(`1 every page shows data, ${theme}`, async () => {
      writeFileSync(path.join(at.dir, 'data/User/settings.json'), JSON.stringify({ ...settings, 'workbench.colorTheme': label }));
      await pause(2500);
      for (const page of PAGES) {
        const frame = await go(page);
        if (page === 'Map') await frame.locator('main canvas').waitFor({ timeout: 10_000 });
        else await sees(words[page]);
        await pause(page === 'Map' ? 2500 : 500);
        await shot(`${page.toLowerCase()}-${theme}`);
      }
    });
  }
  await check('2 an exercise opens from its row', async () => {
    const frame = await go('Exercises');
    await frame.getByRole('button', { name: /split/i }).and(frame.locator('.title')).first().click();
    await until('ex.py', async () => await activeTab() === 'ex.py');
    await shot('opened');
    await showHome();
  });
  await check('2 an exercise is shown in the tree', async () => {
    const frame = await go('Exercises');
    const row = frame.locator('main li[data-dir]', { hasText: /split/i }).first(), inTree = row.getByRole('button', { name: /^Show in tree: / });
    // A narrow row keeps its actions behind the arrow.
    if (!await inTree.isVisible()) await row.getByRole('button', { name: /^Details: / }).click();
    await inTree.click();
    const picked = e.page.locator('.part.sidebar .monaco-list-row.selected, .part.sidebar .monaco-list-row.focused', { hasText: /split/i });
    await picked.first().waitFor({ timeout: 10_000 });
    await shot('revealed');
    // The same by keyboard, from the menu of the row. The side bar is closed first, so the old mark cannot count.
    await e.command('View: Toggle Primary Side Bar Visibility');
    await picked.first().waitFor({ state: 'hidden' });
    await showHome();
    const again = await go('Exercises');
    await again.locator('main li[data-dir]', { hasText: /split/i }).first().locator('[data-stop]').focus();
    await e.page.keyboard.press('Shift+F10');
    const entry = again.getByRole('menuitem', { name: 'Show in tree' });
    for (let n = 0; n < 8 && !await entry.evaluate((el) => el === document.activeElement); n++) await e.page.keyboard.press('ArrowDown');
    await e.page.keyboard.press('Enter');
    await picked.first().waitFor({ timeout: 10_000 });
  });
  await check('2 copy fills the real clipboard', async () => {
    const frame = await go('Roadmaps');
    const copy = frame.getByRole('button', { name: 'Copy a prompt for a new exercise' }).first();
    if (!await copy.count()) await frame.locator('main .steps button').first().click();
    await copy.click();
    await sees('Copied.');
    const prompt = (await frame.locator('main details pre, main details textarea').first().evaluate((el) => (el as HTMLTextAreaElement).value ?? el.textContent)) ?? '';
    const pasted = await e.clipboard();
    const plain = (text: string) => text.replace(/\s+/g, '');
    expect(prompt.length > 20 && plain(pasted).includes(plain(prompt).slice(0, 60)), `the clipboard has "${pasted.slice(0, 80)}"`);
    await showHome();
  });
  await check('3 a search result jumps to its item', async () => {
    const frame = await go('Exercises');
    await frame.getByRole('combobox', { name: /^Search/ }).fill('metaclasses');
    await frame.getByRole('option', { name: /metaclasses/i }).first().waitFor();
    const top = async () => (await frame.locator('nav[aria-label=Pages]').boundingBox())!.y;
    const before = await top();
    await shot('search');
    await e.page.keyboard.press('Enter');
    await until('Roadmaps', async () => await openPage() === 'Roadmaps');
    await until('the focus on the item', () => frame.evaluate(() => /metaclasses/i.test(document.activeElement?.closest('[data-id]')?.textContent ?? '')));
    await shot('jumped');
    expect(await top() === before, `the whole page moved by ${await top() - before}px`);
  });
  await check('4 a moved map item reaches the file', async () => {
    const frame = await go('Map');
    const canvas = frame.locator('main canvas');
    await canvas.waitFor();
    await pause(3000);
    const box = (await canvas.boundingBox())!;
    const find = async () => {
      for (let y = box.height * 0.8; y > 60; y -= 8) for (let x = box.width * 0.2; x < box.width * 0.8; x += 14) {
        await e.page.mouse.move(box.x + x, box.y + y);
        if (await canvas.evaluate((el) => el.style.cursor) === 'pointer') return { x: box.x + x, y: box.y + y };
      }
      throw new Error('no item under the pointer');
    };
    const from = await find();
    await e.page.mouse.down();
    await e.page.mouse.move(from.x + 70, from.y - 50, { steps: 8 });
    await e.page.mouse.up();
    await until('a pin in state.json', () => Object.keys(readJson(at.state).pins).length, 8000);
    await shot('map-moved');
  });
  await check('5 an outside change to focus.json shows', async () => {
    await go('Focus');
    const file = readJson(at.focus);
    const id = Object.keys(file.sessions)[0];
    Object.assign(file.sessions[id], { title: 'Named from outside', updatedAt: new Date().toISOString() });
    writeFileSync(at.focus, JSON.stringify(file));
    const name = (await home()).getByLabel('Name of the session');
    await until('the new name', async () => await name.first().inputValue() === 'Named from outside', 12_000);
  });
  await check('5 an outside attempt shows', async () => {
    await go('Exercises');
    appendFileSync(path.join(at.set, 'loops/02-early-stop/.grade/attempts.jsonl'), attempt('pass', 'a3'));
    await until('passed', async () => /passed/i.test(await (await row('early')).innerText()), 12_000);
  });
  await check('5 an exercise made outside shows, and its later attempt too', async () => {
    addExercise(at, 'sorting/01-by-price');
    await sees(/price/i, 15_000);
    await pause(2500); // the first refresh is over: only the attempt can cause the next one
    appendFileSync(path.join(at.set, 'sorting/01-by-price/.grade/attempts.jsonl'), attempt('pass', 'b1'));
    await until('passed', async () => /passed/i.test(await (await row('price')).innerText()), 12_000)
      .catch(async () => { throw new Error(`the row still says "${(await (await row('price')).innerText()).replaceAll('\n', ' ')}"`); });
  });
  await check('6 a hidden tab keeps typed text', async () => {
    const frame = await go('Focus');
    await frame.getByLabel('Name of a new session').fill('Half a na');
    await e.command('File: New Untitled Text File');
    await pause(1500);
    await showHome();
    await pause(1500);
    expect(await (await home()).getByLabel('Name of a new session').inputValue() === 'Half a na', 'the typed text is gone');
  });
  await check('6 a window reload brings back the page and its view', async () => {
    const filter = (await go('Exercises')).getByLabel('Filter by title or topic');
    await filter.fill('split');
    await pause(1500);
    await e.command('Developer: Reload Window');
    await pause(6000);
    await e.page.locator('.monaco-workbench').waitFor({ timeout: 60_000 });
    await sees(/split/i, 40_000);
    expect(await openPage() === 'Exercises', `the page is ${await openPage()}`);
    expect(await (await home()).getByLabel('Filter by title or topic').inputValue() === 'split', 'the filter is gone');
    await go('Skills');
    await pause(1500);
    await e.command('Developer: Reload Window');
    await pause(6000);
    await until('Skills after the reload', async () => await openPage() === 'Skills', 40_000);
    await shot('reloaded');
  });
} finally { await e.close(); }
await check('1 the extension host log has no errors', async () => { const errors = hostErrors(at); expect(!errors.length, errors.slice(0, 2).join(' / ')); });

const nobody = learner('empty');
e = await nobody.start();
try {
  await check('7 without data the home says how to begin', async () => {
    await showHome();
    await sees(/exercise/i, 30_000);
    for (const page of PAGES) {
      await go(page);
      await pause(800);
      expect((await main()).trim().length > 20, `${page} says nothing`);
      await shot(`empty-${page.toLowerCase()}`);
    }
    expect(!await (await home()).locator('[role=alert]').count(), 'an error is shown');
  });
} finally { await e.close(); }
await check('7 the extension host log has no errors', async () => { const errors = hostErrors(nobody); expect(!errors.length, errors.slice(0, 2).join(' / ')); });
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
