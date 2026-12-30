// The Files view of the open exercise, and the side bar that opens by itself without pulling anyone away from Explorer or Search.
// Usage: node --experimental-strip-types test/files.e2e.ts <editor folder> <vsix> <scratch folder> <screenshot folder> <sample folder with exercises>
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { openEditor, openList, until } from './editor.ts';

const [app, vsix, scratch, shots, sample] = process.argv.slice(2).map((p) => path.resolve(p));
const dir = path.join(scratch, 'profile');
const workspace = path.join(scratch, 'corner-bakery');
const [bin, trash] = [path.join(scratch, 'bin'), path.join(scratch, 'trash')];
const topic = path.join(workspace, 'tmp/20261230/teaching-exercises/python-dictionaries');
const [one, two, three, four, five] = ['01-missing-key', '02-count-per-item', '03-sort-by-value', '04-extra', '05-extra'].map((name) => path.join(topic, name));

rmSync(scratch, { recursive: true, force: true });
for (const folder of [bin, trash, shots, path.join(dir, 'home/.claude')]) mkdirSync(folder, { recursive: true });
cpSync(sample, workspace, { recursive: true });
for (const copy of [four, five]) cpSync(three, copy, { recursive: true });
writeFileSync(path.join(four, 'ex.py'), 'only_in_four = 1\n');
mkdirSync(path.join(one, 'notes'));
writeFileSync(path.join(one, 'notes/a.txt'), 'a\n');
for (const name of ['part2.txt', 'part10.txt']) writeFileSync(path.join(one, name), `${name}\n`);
// The editor on Linux moves files to the trash with `gio trash <path>`. This one stops working when its trash folder is gone.
writeFileSync(path.join(bin, 'gio'), `#!/bin/sh\n[ "$1" = trash ] && [ -d "${trash}" ] || exit 1\nshift\n[ "$1" = -- ] && shift\nexec mv "$1" "${trash}/"\n`);
chmodSync(path.join(bin, 'gio'), 0o755);

const base = { 'security.workspace.trust.enabled': false, 'git.enabled': false, 'chat.disableAIFeatures': true, 'window.menuStyle': 'custom', 'window.dialogStyle': 'custom', 'window.title': '${rootPath}', 'search.useIgnoreFiles': false };
const set = async (extra: object) => { writeFileSync(path.join(dir, 'data/User/settings.json'), JSON.stringify({ ...base, ...extra })); await pause(2500); };

let failed = 0;
async function check(name: string, body: () => Promise<unknown>) {
  try { const note = await body(); console.log(`PASS ${name}${typeof note === 'string' ? `: ${note}` : ''}`); }
  catch (error) { failed++; console.log(`FAIL ${name}: ${String(error).split('\n')[0].slice(0, 260)}`); await e.shot(path.join(shots, `fail-${name.replace(/\W+/g, '-')}.png`)).catch(() => {}); for (let n = 0; n < 2; n++) await e.page.keyboard.press('Escape').catch(() => {}); }
}
const expect = (ok: unknown, what: string) => { if (!ok) throw new Error(what); };
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

const e = await openEditor({ app, vsix, dir, workspace, settings: { ...base, 'teachIde.reopenWindow': false }, env: { PATH: `${bin}:${process.env.PATH}`, ELECTRON_TRASH: 'gio' } });
const side = e.page.locator('.part.sidebar');
const front = () => side.locator('.composite.title').innerText().then((text) => text.trim().toLowerCase(), () => '');
const pane = (title: string | RegExp) => side.locator('.pane', { has: e.page.locator('.pane-header', { hasText: title }) }).first();
const exercise = (name: string) => pane(/^\s*Exercises/i).locator('.monaco-list-row', { hasText: name }).first();
const files = pane(/Files: /i);
const file = (name: string) => files.locator('.monaco-list-row').filter({ has: e.page.locator('.label-name', { hasText: new RegExp(`^${name.replace('.', '\\.')}$`) }) }).first();
const names = async () => (await files.locator('.monaco-list-row .label-name').allInnerTexts()).join('|');
const filesOf = (folder: string) => until(`Files: ${path.basename(folder)}`, async () => (await files.locator('.pane-header').innerText()).toLowerCase().includes(`files: ${path.basename(folder)}`));
const activeTab = () => e.page.locator('.tab.active .label-name').first().innerText().catch(() => '');
const isPreview = () => e.page.locator('.tab.active .monaco-icon-label.italic').count();
const showExplorer = async () => {
  const icon = e.page.locator('.part.activitybar').getByRole('tab', { name: /^Explorer/ });
  if (await icon.getAttribute('aria-selected') !== 'true') await icon.click();
  await until('Explorer', async () => (await front()).includes('explorer'));
};
const explorerRow = (name: string) => side.locator('.explorer-folders-view .monaco-list-row', { hasText: name });
/** Opens a file as Quick Open does: a tab that stays. */
const quickOpen = async (target: string) => {
  await e.page.keyboard.press('Control+p');
  await e.page.locator('.quick-input-widget input.input').fill(target);
  await e.page.locator('.quick-input-list .monaco-list-row', { hasText: path.basename(target) }).first().waitFor();
  await pause(600);
  await e.page.keyboard.press('Enter');
  await until(path.basename(target), async () => await activeTab() === path.basename(target));
};
const panelComes = () => until('the teach-ide side bar', async () => (await front()).includes('teach-ide'), 10_000);
const staysOn = async (view: string) => { await pause(3000); expect((await front()).includes(view), `the side bar shows ${await front()}`); };
let typed = 0;
/** Types without clicking anywhere first, then takes it back. */
const typingLands = async () => {
  await pause(1500);
  const mark = `zq${++typed}zq`;
  await e.page.keyboard.type(mark);
  await until(`${mark} in the editor`, async () => (await e.page.locator('.editor-instance .view-lines').first().innerText()).includes(mark), 5000);
  await e.page.keyboard.press('Control+z');
  await until('the text to go', async () => !(await e.page.locator('.editor-instance .view-lines').first().innerText()).includes(mark), 5000);
};
const box = e.page.locator('.quick-input-widget input.input');
const enter = async (text: string) => { await box.waitFor(); await box.fill(text); await pause(300); await e.page.keyboard.press('Enter'); };
const button = async (name: string) => { await files.locator('.pane-header').hover(); await files.getByRole('button', { name, exact: true }).click(); };
const menu = async (target: string, item: string) => { await file(target).click({ button: 'right' }); await e.page.locator('.monaco-menu').waitFor(); await pause(600); /* the editor ignores a click right after the menu opens */ await e.page.getByRole('menuitem', { name: item }).first().click(); };
const dialog = e.page.locator('.monaco-dialog-box');
const onDisk = (name: string) => existsSync(path.join(one, name));

await check('the project shows no Files view', async () => {
  await openList(e.page);
  await exercise('01-missing-key').waitFor({ timeout: 30_000 });
  await pause(1000);
  expect(!await files.count(), 'it shows');
});
await check('a click in Explorer on an exercise file keeps Explorer', async () => {
  await showExplorer();
  for (const name of ['tmp', '01-missing-key', 'ex.py']) {
    if (name === '01-missing-key' && !await explorerRow(name).count()) await explorerRow('python-dictionaries').last().click();
    await explorerRow(name).first().waitFor({ timeout: 10_000 });
    await explorerRow(name).first().click();
    await pause(700);
  }
  await until('ex.py', async () => await activeTab() === 'ex.py');
  expect(await isPreview(), 'the tab is not a preview');
  await staysOn('explorer');
});
await check('a click on a Search result keeps Search', async () => {
  await e.command('Search: Find in Files');
  await until('Search', async () => (await front()).includes('search'));
  await e.page.keyboard.type('only_in_four');
  await e.page.keyboard.press('Enter');
  await side.locator('.search-view .linematch').first().click();
  await until('ex.py of 04', async () => (await e.page.locator('.editor-instance .view-lines').first().innerText()).includes('only_in_four'));
  await staysOn('search');
});
await check('a double click in Explorer keeps Explorer', async () => {
  await showExplorer();
  await e.command('View: Close All Editors');
  if (!await explorerRow('README.md').count()) await explorerRow('01-missing-key').first().click();
  await explorerRow('README.md').first().dblclick();
  await until('README.md', async () => await activeTab() === 'README.md');
  expect(!await isPreview(), 'the tab is still a preview');
  await staysOn('explorer');
});
await check('Quick Open shows the side bar once, and typing still lands in the editor', async () => {
  await e.command('View: Close All Editors');
  await quickOpen(path.join(one, 'ex.py'));
  await panelComes();
  await typingLands();
  await filesOf(one);
  await showExplorer();
  await quickOpen(path.join(one, 'README.md'));
  await staysOn('explorer');
});
await check('a file from the command line shows the side bar, and typing still lands in the editor', async () => {
  const { binary, flags, env } = (e as any).launch;
  execFileSync('xvfb-run', ['-a', binary, '--no-sandbox', '--disable-gpu', ...flags, '--reuse-window', path.join(two, 'ex.py')], { env, stdio: 'ignore', timeout: 30_000 });
  await panelComes();
  await typingLands();
  await filesOf(two);
});
await check('a hidden side bar opens, and typing still lands in the editor', async () => {
  await e.command('View: Toggle Primary Side Bar Visibility');
  await until('no side bar', async () => !await side.isVisible());
  await quickOpen(path.join(five, 'ex.py'));
  await until('the side bar', () => side.isVisible(), 10_000);
  await panelComes();
  await typingLands();
});
await check('a click in the exercise list, same window: typing lands in the editor', async () => {
  await exercise('02-count-per-item').click();
  await filesOf(two);
  await typingLands();
});
await check('teachIde.showPanel off: nothing opens the side bar', async () => {
  await set({ 'teachIde.reopenWindow': false, 'teachIde.showPanel': false });
  await showExplorer();
  await quickOpen(path.join(three, 'ex.py'));
  await staysOn('explorer');
});

await check('after the window reopened: the side bar shows, typing lands in the editor, the files are listed', async () => {
  await set({});
  await e.command('View: Close All Editors');
  await openList(e.page);
  await exercise('01-missing-key').click();
  await until('the exercise window', async () => (await e.page.title()).trim().endsWith('01-missing-key') && await activeTab() === 'ex.py', 40_000);
  await panelComes();
  await filesOf(one);
  await until('the files', async () => await names() === 'notes|ex.py|part2.txt|part10.txt|README.md').catch(async () => { throw new Error(`the list is ${await names()}`); });
  await pause(4000);
  await typingLands();
  await e.shot(path.join(shots, 'files-view.png'));
  return names();
});
await check('one click previews a file, a double click keeps it', async () => {
  await file('part2.txt').click();
  await until('part2.txt', async () => await activeTab() === 'part2.txt');
  expect(await isPreview(), 'one click made a tab that stays');
  await file('part2.txt').dblclick();
  await until('a kept tab', async () => !await isPreview());
});
await check('files made and removed on disk show up, also in new nested folders', async () => {
  mkdirSync(path.join(one, 'deep/er'), { recursive: true });
  writeFileSync(path.join(one, 'deep/er/x.txt'), 'x');
  await file('deep').waitFor();
  await file('deep').click();
  await file('er').click();
  await file('x.txt').waitFor();
  writeFileSync(path.join(one, 'deep/er/y.txt'), 'y');
  await file('y.txt').waitFor();
  rmSync(path.join(one, 'deep'), { recursive: true });
  await until('deep to go', async () => !await file('deep').count());
});
await check('saving a file does not draw the list again', async () => {
  const changes = async (act: () => Promise<unknown>) => {
    await files.locator('.monaco-list-rows').evaluate((node) => { const seen = window as any; seen.changes = 0; seen.look?.disconnect(); seen.look = new MutationObserver((all) => { seen.changes += all.length; }); seen.look.observe(node, { childList: true, subtree: true, attributes: true, characterData: true }); });
    await act();
    await pause(2000);
    return e.page.evaluate(() => (window as any).changes as number);
  };
  const saved = await changes(async () => { writeFileSync(path.join(one, 'part10.txt'), 'saved\n'); });
  const drawn = await changes(() => button('Refresh Files'));
  expect(!saved && drawn, `${saved} changes after a save, ${drawn} after Refresh`);
  return `${saved} changes after a save, ${drawn} after Refresh`;
});
await check('New File and New Folder in the title', async () => {
  await file('README.md').click();
  await button('New File...');
  await enter('made.py');
  await until('made.py open', async () => await activeTab() === 'made.py');
  await file('made.py').waitFor();
  await button('New Folder...');
  await enter('made');
  await file('made').waitFor();
  expect(onDisk('made.py') && onDisk('made'), 'not on disk');
});
await check('New File and New Folder on a right click go into that folder', async () => {
  await menu('made', 'New File');
  await enter('inner.py');
  await until('made/inner.py', () => onDisk('made/inner.py'));
  await menu('made', 'New Folder');
  await enter('inside');
  await until('made/inside', () => onDisk('made/inside'));
});
await check('a private name is refused', async () => {
  await button('New Folder...');
  await box.waitFor();
  await box.fill('.grade');
  await e.page.locator('.quick-input-widget', { hasText: 'does not show .grade' }).waitFor({ timeout: 5000 });
  await e.page.keyboard.press('Escape');
});
await check('Rename takes the open tab along', async () => {
  await file('made.py').click();
  await menu('made.py', 'Rename');
  await enter('renamed.py');
  await file('renamed.py').waitFor();
  await until('the tab', async () => await activeTab() === 'renamed.py');
  expect(!onDisk('made.py') && onDisk('renamed.py'), 'not renamed on disk');
});
await check('Delete: Cancel keeps the file, Move to Trash puts it in the trash', async () => {
  await menu('renamed.py', 'Delete');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await pause(1000);
  expect(onDisk('renamed.py'), 'Cancel deleted it');
  await menu('renamed.py', 'Delete');
  await dialog.getByRole('button', { name: 'Move to Trash' }).click();
  await until('the row to go', async () => !await file('renamed.py').count());
  expect(!await dialog.count() && !onDisk('renamed.py') && existsSync(path.join(trash, 'renamed.py')), 'it is not in the trash');
});
await check('Delete with no working trash: asks before it deletes for good', async () => {
  rmSync(trash, { recursive: true });
  const again = async (answer: string) => {
    await menu('part10.txt', 'Delete');
    await dialog.getByRole('button', { name: 'Move to Trash' }).click();
    await dialog.getByRole('button', { name: 'Delete Permanently' }).waitFor({ timeout: 15_000 });
    await dialog.getByRole('button', { name: answer }).click();
    await pause(1000);
  };
  await again('Cancel');
  expect(onDisk('part10.txt'), 'Cancel deleted it');
  await again('Delete Permanently');
  await until('the row to go', async () => !await file('part10.txt').count());
  expect(!onDisk('part10.txt'), 'it is still on disk');
});
await check('Collapse All closes the folders, and Refresh keeps the list', async () => {
  if (!await file('a.txt').count()) await file('notes').click();
  await file('a.txt').waitFor();
  await button('Collapse All');
  await until('closed folders', async () => !await file('a.txt').count());
  const before = await names();
  await button('Refresh Files');
  await pause(1000);
  expect(await names() === before, `${before} became ${await names()}`);
});
await check('nothing was typed into the exercise by the tests', async () => expect(readFileSync(path.join(one, 'ex.py'), 'utf8') === readFileSync(path.join(sample, path.relative(workspace, one), 'ex.py'), 'utf8'), 'ex.py changed'));
await e.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
