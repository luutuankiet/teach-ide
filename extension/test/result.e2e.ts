// How the result of a check opens, closes and falls back, in a real editor with the packaged .vsix and the stub claude.
// Usage: node --experimental-strip-types test/result.e2e.ts <editor folder> <vsix> <scratch folder> <screenshot folder> <sample folder with exercises>
import { chmodSync, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { Frame } from 'playwright-core';
import { openEditor, until, type Editor } from './editor.ts';

const [app, vsix, scratch, shots, sample] = process.argv.slice(2).map((p) => path.resolve(p));
const dir = path.join(scratch, 'profile');
const workspace = path.join(scratch, 'corner-bakery');
const bin = path.join(scratch, 'bin');
const mode = path.join(scratch, 'mode');
const socket = `teach-ide-e2e-${process.pid}`;

rmSync(scratch, { recursive: true, force: true });
for (const folder of [bin, shots]) mkdirSync(folder, { recursive: true });
cpSync(sample, workspace, { recursive: true });
cpSync(path.join(import.meta.dirname, 'stub-claude.mjs'), path.join(bin, 'claude.mjs'));
writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\nexec node ${bin}/claude.mjs "$@"\n`);
chmodSync(path.join(bin, 'claude'), 0o755);

const base = { 'security.workspace.trust.enabled': false, 'git.enabled': false, 'chat.disableAIFeatures': true, 'window.menuStyle': 'custom', 'teachIde.reopenWindow': false };
const setMode = (word: string) => writeFileSync(mode, word);
const start = () => openEditor({ app, vsix, dir, workspace, settings: base, scale: 2, env: { PATH: `${bin}:${process.env.PATH}`, TEACH_IDE_TMUX_SOCKET: socket, STUB_MODE: mode } });
/** Changes the settings of the running editor, and gives it time to read them. */
const set = async (more: object) => { writeFileSync(path.join(dir, 'data/User/settings.json'), JSON.stringify({ ...base, ...more })); await e.page.waitForTimeout(2000); };

let failed = 0;
let e: Editor;
const shot = (name: string) => e.shot(path.join(shots, `${name}.png`));
async function check(name: string, body: () => Promise<unknown>) {
  try { const note = await body(); console.log(`PASS ${name}${typeof note === 'string' ? `: ${note}` : ''}`); }
  catch (error) { failed++; console.log(`FAIL ${name}: ${String(error).split('\n').filter((line, n) => !n || /intercepts|not visible/.test(line)).slice(0, 2).join(' ').slice(0, 400)}`); await shot(`fail-${name.replace(/\W+/g, '-')}`).catch(() => {}); for (const page of await pages().catch(() => [])) await page.locator('#close').click({ timeout: 5000 }).catch(() => {}); }
}
const expect = (ok: unknown, what: string) => { if (!ok) throw new Error(what); };
const row = (words: string) => e.page.locator('.part.sidebar .monaco-list-row', { hasText: words }).first();
/** The mouse leaves the list first: the tooltip of the last row can lie over the next one. */
const press = async (name: string) => { await e.page.mouse.move(700, 450); await e.page.locator('.hover-contents').first().waitFor({ state: 'hidden' }); await row(name).hover(); await row(name).getByRole('button', { name: 'Check solution' }).click(); };
/** The button at the bottom right. After a restart the left side may show the Explorer, which has no button. */
const checkButton = () => e.page.locator('.statusbar-item', { hasText: 'Check solution' });
const toast = (words: string) => e.page.locator('.notification-toast', { hasText: words }).first();
const popups = () => e.page.locator('.modal-editor-part').count();
const tabs = async () => (await e.page.locator('.tab .label-name').allInnerTexts()).join('|');
const pages = async () => {
  const open: Frame[] = [];
  for (const frame of e.page.frames()) if (await frame.locator('main #title').count().catch(() => 0)) open.push(frame);
  return open;
};
const result = (words: string) => until(`a result page with "${words}"`, async () => { for (const frame of await pages()) if ((await frame.locator('main').innerText()).includes(words)) return frame; });
const noResult = () => until('no result page', async () => !(await pages()).length && !(await tabs()).includes('Check result'));
const close = async (page: Frame) => { await page.locator('#close').click(); await noResult(); };
const typing = async () => {
  await e.page.waitForTimeout(500);
  await e.page.keyboard.type('QZ');
  await until('typing in ex.py', async () => (await e.page.locator('.editor-group-container .view-lines').first().innerText()).includes('QZ'), 5000);
  for (let i = 0; i < 2; i++) await e.page.keyboard.press('Backspace');
};
/** Checks the page has no bar at the bottom, during its animations, at rest and in a narrow window. */
const noSidewaysBar = async (page: Frame) => {
  const measure = (width: string, times: number) => page.locator('main').evaluate(async (main: HTMLElement, [size, count]) => {
    main.style.width = size as string;
    let bar = 0;
    for (let i = 0; i < (count as number); i++) { bar = Math.max(bar, main.offsetHeight - main.clientHeight - 2); await new Promise((done) => setTimeout(done, 20)); }
    return { bar, cut: main.scrollWidth - main.clientWidth, scrolls: main.scrollHeight > main.clientHeight };
  }, [width, times] as const);
  const sizes = [await measure('', 50), await measure('240px', 5)];
  await measure('', 1);
  expect(sizes.every(({ bar, cut }) => bar === 0 && cut <= 0), JSON.stringify(sizes));
  return JSON.stringify(sizes);
};

setMode('retry');
e = await start();
const inPopup = !path.resolve(app).includes('106');
await row('01-missing-key').waitFor({ timeout: 40_000 });
await e.page.locator('.quick-input-widget .monaco-list-row', { hasText: 'Not now' }).click(); // the question about the plugin
await row('01-missing-key').click();
await until('ex.py', async () => (await tabs()).includes('ex.py'));
await check('Escape gives the typing back to the exercise file', async () => {
  await press('01-missing-key');
  await result('01-missing-key');
  expect(await popups() === (inPopup ? 1 : 0), `${await popups()} pop-ups`);
  const title = inPopup ? (await e.page.locator('.modal-editor-part').innerText()).split('\n').filter(Boolean).join('|') : await tabs();
  await e.page.waitForTimeout(700);
  await e.page.keyboard.press('Escape');
  await noResult();
  await typing();
  expect(title.includes('Check result') && !title.includes('teach-ide-result') && !title.includes('/'), title);
  return title;
});
await check('a second result replaces the one that is open', async () => {
  await press('01-missing-key');
  await e.page.waitForTimeout(1200);
  await press('02-count-per-item');
  await result('01-missing-key');
  const page = await result('02-count-per-item');
  await e.page.waitForTimeout(1500);
  expect((await pages()).length === 1, 'more than one page');
  await close(page);
  await typing();
});
await check('a long message scrolls down and never sideways', async () => {
  setMode('long');
  await press('01-missing-key');
  const page = await result('Passed');
  const sizes = await noSidewaysBar(page);
  expect(sizes.includes('"scrolls":true'), 'the long message does not scroll');
  await shot('long');
  await close(page);
  return sizes;
});
await check('a pass has confetti and no sideways bar', async () => {
  setMode('pass');
  await press('01-missing-key');
  const page = await result('Passed');
  expect(await page.locator('canvas').count() === 1, 'no confetti');
  const sizes = await noSidewaysBar(page);
  await close(page);
  return sizes;
});
await check('light theme', async () => {
  await set({ 'workbench.colorTheme': 'Default Light Modern' });
  for (const [word, title] of [['pass', 'Passed'], ['retry', 'Almost there']]) {
    setMode(word);
    await press('01-missing-key');
    const page = await result(title);
    expect(await page.locator('body.vscode-light').count(), 'not a light theme');
    await e.page.waitForTimeout(400);
    await shot(`light-${word}`);
    await close(page);
  }
});
await check('reduced motion shows no confetti', async () => {
  setMode('pass');
  const still = async (how: string) => {
    await press('01-missing-key');
    const page = await result('Passed');
    expect(!await page.locator('canvas').count(), `confetti with ${how}`);
    expect(await page.locator('main').evaluate((main) => getComputedStyle(main).animationName) === 'none', `movement with ${how}`);
    await close(page);
  };
  await set({ 'workbench.reduceMotion': 'on' });
  await still('the setting of the editor');
  await set({ 'workbench.reduceMotion': 'off' });
  await e.page.emulateMedia({ reducedMotion: 'reduce' });
  await still('the setting of the system');
  await e.page.emulateMedia({ reducedMotion: null });
});
await check('the setting "notification" shows a notification and no page', async () => {
  await set({ 'teachIde.resultDisplay': 'notification' });
  await press('01-missing-key');
  await toast('Passed: 01-missing-key').waitFor();
  await e.page.waitForTimeout(1000);
  expect(!(await pages()).length, 'a page as well');
  await e.command('Notifications: Clear All Notifications');
});
await check('with pop-ups turned off the result opens in a tab', async () => {
  await set({ 'workbench.editor.useModal': 'off' });
  await press('01-missing-key');
  await result('Passed');
  expect(await popups() === 0 && (await tabs()).includes('Check result'), await tabs());
  expect(await e.page.locator('.editor-group-container').count() === 1, 'it opened a split');
});
/** The result page of the check before stays open while the editor closes. */
const restart = async () => {
  await e.close();
  e = await start();
  await checkButton().waitFor({ timeout: 40_000 });
  await e.page.waitForTimeout(4000);
  await noResult();
  expect(await popups() === 0 && (await tabs()).includes('ex.py'), await tabs());
};
await check('a result left open in a tab is gone after a restart', restart);
await check('a result left open at the front is gone after a restart', async () => {
  await set({});
  await checkButton().click();
  await result('Passed');
  await restart();
});
await e.close();

setMode('pass');
e = await start();
await check('a check pressed as soon as the window has reopened on an exercise shows its result, and closing it leaves the file', async () => {
  await set({ 'teachIde.reopenWindow': true });
  if (!await row('02-').waitFor({ timeout: 10_000 }).then(() => true, () => false)) await e.page.locator('.part.activitybar').getByRole('tab', { name: /teach-ide/i }).click();
  await e.page.evaluate(() => { (window as any).samePage = true; });
  await row('02-').click();
  await until('a reload', () => e.page.evaluate(() => !(window as any).samePage), 40_000);
  await e.page.locator('.statusbar-item', { hasText: /Check (solution|again)/ }).click({ timeout: 40_000 });
  const page = await result('Passed');
  await shot('result-after-reopen');
  await close(page);
  await e.page.waitForTimeout(2000);
  expect(await tabs() === 'ex.py' && !(await pages()).length, `open: ${await tabs()}`);
  await typing();
});
await e.close();
await set({}).catch(() => {});

const extensions = path.join(dir, 'extensions');
const code = path.join(extensions, readdirSync(extensions).find((name) => /teach-ide/.test(name))!, 'dist/extension.js');
const text = readFileSync(code, 'utf8');
writeFileSync(code, text.replaceAll('_workbench.openWith', '_workbench.missing').replaceAll('createWebviewPanel', 'missingPanel'));
e = await start();
await check('when no page can open, the notification shows the result', async () => {
  expect(text.includes('_workbench.openWith') && text.includes('createWebviewPanel'), 'nothing was broken for this check');
  await checkButton().waitFor({ timeout: 40_000 });
  await e.page.waitForTimeout(3000);
  await checkButton().click();
  await toast('Passed: 01-missing-key').waitFor();
  expect(!(await pages()).length, 'a page as well');
});
await e.close();
try { execFileSync('tmux', ['-L', socket, 'kill-server'], { stdio: 'ignore' }); } catch { /* none left */ }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
