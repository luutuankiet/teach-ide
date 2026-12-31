// The page "How exercises work": every way in, its buttons and its looks, in a real editor with the packaged .vsix and the stub claude.
// Usage: node --experimental-strip-types test/help.e2e.ts <editor folder> <vsix> <scratch folder> <screenshot folder> <sample folder with exercises>
import { chmodSync, cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Frame, Locator } from 'playwright-core';
import { COMMANDS, PHRASES } from '../src/help-page.ts';
import { openEditor, until, type Editor } from './editor.ts';

const [app, vsix, scratch, shots, sample] = process.argv.slice(2).map((p) => path.resolve(p));
const TITLE = 'How exercises work';
const EXERCISE = '01-missing-key';
const THEMES = [['Default Dark Modern', 'vscode-dark'], ['Default Light Modern', 'vscode-light'], ['Default High Contrast', 'vscode-high-contrast'], ['Default High Contrast Light', 'vscode-high-contrast-light']];
const workspace = path.join(scratch, 'corner-bakery');
const empty = path.join(scratch, 'empty');
const bin = path.join(scratch, 'bin');
const mode = path.join(scratch, 'mode');

rmSync(scratch, { recursive: true, force: true });
for (const folder of [bin, shots, empty]) mkdirSync(folder, { recursive: true });
cpSync(sample, workspace, { recursive: true });
cpSync(path.join(import.meta.dirname, 'stub-claude.mjs'), path.join(bin, 'claude.mjs'));
writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\nexec node ${bin}/claude.mjs "$@"\n`);
chmodSync(path.join(bin, 'claude'), 0o755);
writeFileSync(mode, 'retry');

const base = { 'security.workspace.trust.enabled': false, 'git.enabled': false, 'chat.disableAIFeatures': true, 'window.menuStyle': 'custom', 'teachIde.tmux': false, 'extensions.ignoreRecommendations': true };
const start = (name: string, folder: string) => openEditor({ app, vsix, dir: path.join(scratch, name), workspace: folder, settings: base, scale: 2, env: { PATH: `${bin}:${process.env.PATH}`, STUB_MODE: mode } });

let e: Editor;
let failed = 0;
const shot = (name: string) => e.shot(path.join(shots, `${name}.png`));
async function check(name: string, body: () => Promise<unknown>) {
  try { await body(); console.log(`PASS ${name}`); }
  catch (error) { failed++; console.log(`FAIL ${name}: ${String(error).split('\n').slice(0, 3).join(' ').slice(0, 400)}`); await shot(`fail-${name.replace(/\W+/g, '-')}`).catch(() => {}); await e.page.keyboard.press('Escape'); }
}
const expect = (ok: unknown, what: string) => { if (!ok) throw new Error(what); };

const helpFrames = async () => {
  const found: Frame[] = [];
  for (const frame of e.page.frames()) if (await frame.locator('.phrases').count().catch(() => 0)) found.push(frame);
  return found;
};
const helpTabs = () => e.page.locator('.tab', { hasText: TITLE });
const closeHelp = async () => { await e.command('View: Close All Editors'); await until('no help page', async () => await helpTabs().count() === 0); };
const opened = () => until('the help page', async () => { const [frame] = await helpFrames(); return await helpTabs().count() === 1 && frame && await frame.locator('h1').isVisible() ? frame : undefined; });
const openHelp = async () => { await e.command(`teach-ide: ${TITLE}`); return opened(); };
const pressOnPage = async (id: keyof typeof COMMANDS) => { await (await openHelp()).locator(`[data-command="${id}"]`).click(); };
const wayIn = (name: string, click: () => Promise<unknown>) => check(`${name} opens the page`, async () => { await closeHelp(); await click(); await opened(); });

const list = () => e.page.locator('.part.sidebar .pane', { has: e.page.locator('.pane-header', { hasText: 'Exercises' }) }).first();
const listIcon = () => list().locator('.pane-header .action-label.codicon-question');
const row = () => e.page.locator('.part.sidebar .monaco-list-row', { hasText: EXERCISE }).first();
const input = (words: string) => e.page.locator('.quick-input-widget', { hasText: words });
const pickFirst = async (title: string) => { await input(title).waitFor(); await input(title).locator('.monaco-list-row').first().click(); };
const stuck = () => e.page.locator('.statusbar-item', { hasText: 'Stuck?' });
const visible = async (what: Locator) => { await what.first().waitFor({ timeout: 15_000 }); };

e = await start('profile', workspace);
try {
  await row().waitFor({ timeout: 40_000 });
  await e.page.waitForTimeout(1500);

  await wayIn('the command palette', openHelp);
  await wayIn('the icon above the list', async () => { await list().hover(); await listIcon().click(); });
  await check('the icon above the chat is in sight without the mouse', async () => {
    await closeHelp();
    await e.page.mouse.move(700, 450);
    const icon = e.page.locator('.part.auxiliarybar .action-label.codicon-question:visible');
    await visible(icon);
    await icon.click();
    await opened();
  });
  await check('"Stuck?" is in sight only while an exercise is open, and opens the page', async () => {
    await closeHelp();
    expect(await stuck().count() === 0 || !await stuck().isVisible(), 'it shows with no exercise open');
    await row().click();
    await visible(stuck());
    await e.page.waitForTimeout(1500);
    await shot('stuck-button');
    await stuck().click();
    await opened();
  });
  await check('a second open goes back to the same tab', async () => {
    const page = await openHelp();
    await page.evaluate(() => { document.body.dataset.same = 'yes'; });
    await row().click();
    await until('the exercise in front', async () => !(await e.page.locator('.tab.active').innerText()).includes(TITLE));
    const again = await openHelp();
    expect(await again.evaluate(() => document.body.dataset.same) === 'yes', 'the page was made again');
    expect(await helpTabs().count() === 1, 'there are two tabs');
  });

  for (const [n, { say }] of PHRASES.entries()) await check(`Copy puts phrase ${n + 1} on the clipboard`, async () => {
    const page = await openHelp();
    const button = page.locator(`[data-copy="${n}"]`);
    await button.click();
    await until('"Copied" on the button', async () => await button.innerText() === 'Copied');
    const text = (await e.clipboard()).trim();
    expect(text === say, `the clipboard has "${text}"`);
  });
  await check('the keyboard alone reaches a button and presses it', async () => {
    const page = await openHelp();
    await page.locator('h1').click();
    await e.page.keyboard.press('Tab');
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.command) === 'teachIde.firstExercise', 'Tab did not reach the first button');
    await e.page.keyboard.press('Enter');
    await visible(input('What do you want to learn?'));
    await e.page.keyboard.press('Escape');
  });

  await check('Open README', async () => {
    const keyboardAt = () => e.page.evaluate(() => (document.activeElement instanceof HTMLIFrameElement ? document.activeElement.name : ''));
    await (await openHelp()).locator('h1').click();
    const helpFrame = await keyboardAt();
    expect(helpFrame !== '', 'the help page did not get the keyboard');
    await pressOnPage('teachIde.openReadme');
    await pickFirst('Open README');
    await visible(e.page.locator('.tab', { hasText: 'README.md' }));
    // The preview takes the keyboard a moment after its tab shows, which closes a command list opened in between.
    await until('the preview has the keyboard', async () => { const at = await keyboardAt(); return at !== '' && at !== helpFrame; });
  });
  await check('Check my setup', async () => { await pressOnPage('teachIde.checkSetup'); await visible(input('Signed in')); await e.page.keyboard.press('Escape'); });
  await check('Check solution', async () => {
    await pressOnPage('teachIde.check');
    await pickFirst('Check solution');
    await until('the result of the check', async () => { for (const frame of e.page.frames()) if (await frame.locator('main.retry #close').count().catch(() => 0)) { await frame.locator('#close').click(); return true; } }, 40_000);
  });
  await check('Chat about an exercise', async () => { await pressOnPage('teachIde.chatAbout'); await pickFirst('Chat about this exercise'); await e.pane(); await until('a chat', async () => (await e.text()).trim()); });
  await check('the setup guide, and its link back', async () => {
    await pressOnPage('teachIde.setup');
    const guide = e.page.locator('.gettingStartedContainer');
    await visible(guide.getByText('Get Claude Code ready'));
    await guide.getByText('Make a first exercise').first().click();
    await guide.locator('button, a').filter({ hasText: TITLE }).last().click();
    await opened();
  });

  for (const [theme, kind] of THEMES) await check(`the page in ${theme}`, async () => {
    writeFileSync(path.join(scratch, 'profile/data/User/settings.json'), JSON.stringify({ ...base, 'workbench.colorTheme': theme }));
    const page = await openHelp();
    await until(kind, () => page.evaluate((name) => document.body.classList.contains(name), kind));
    await e.page.waitForTimeout(800);
    await page.evaluate(() => scrollTo(0, 0));
    await e.page.waitForTimeout(300);
    await shot(`${kind}-top`);
    await page.locator('footer').scrollIntoViewIfNeeded();
    await e.page.waitForTimeout(300);
    await shot(`${kind}-end`);
    await page.locator('h1').scrollIntoViewIfNeeded();
  });
  await check('nothing is cut off in a narrow tab', async () => {
    await closeHelp();
    await row().click();
    await visible(e.page.locator('.tab.active', { hasText: 'ex.py' }));
    await e.page.waitForTimeout(500);
    await e.command('View: Split Editor Right');
    await visible(e.page.locator('.tab.active', { hasText: 'ex.py' }));
    await e.page.waitForTimeout(500);
    await e.command('View: Split Editor Right');
    const page = await openHelp();
    await e.page.waitForTimeout(800);
    const size = await page.evaluate(() => ({ width: innerWidth, needs: document.documentElement.scrollWidth }));
    console.log(`     ${JSON.stringify(size)}`);
    await shot('narrow-top');
    await page.locator('.buttons').scrollIntoViewIfNeeded();
    await shot('narrow-end');
    expect(size.width < 420 && size.needs <= size.width, JSON.stringify(size));
  });
} finally { await e.close(); }

for (const [name, folder] of [['an empty project', empty], ['no folder open', '--new-window']]) {
  e = await start(name.replaceAll(' ', '-'), folder);
  try {
    const link = e.page.locator('.part.sidebar .welcome-view-content').first().getByText(TITLE);
    await check(`the list with ${name} has a link to the page`, async () => { await link.waitFor({ timeout: 40_000 }); await e.page.waitForTimeout(1500); await link.click(); await opened(); await shot(name.replaceAll(' ', '-')); });
    await check(`with ${name}, a button that needs an exercise offers to make one`, async () => {
      await pressOnPage('teachIde.chatAbout');
      const toast = e.page.locator('.notification-toast', { hasText: 'There are no exercises in the list yet.' });
      await toast.getByRole('button', { name: 'Make an exercise' }).click();
      await visible(input('What do you want to learn?'));
      await e.page.keyboard.press('Escape');
    });
  } finally { await e.close(); }
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
