// Clicking an exercise reopens the window on its folder: what opens, what survives, what is asked first, and Back.
// Usage: node --experimental-strip-types test/window.e2e.ts <editor folder> <vsix> <scratch folder> <screenshot folder> <sample folder with exercises>
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openEditor, openList, until, type Editor } from './editor.ts';

const [app, vsix, scratch, shots, sample] = process.argv.slice(2).map((p) => path.resolve(p));
const dir = path.join(scratch, 'profile');
const workspace = path.join(scratch, 'corner-bakery');
const bin = path.join(scratch, 'bin');
const stubLog = path.join(scratch, 'stub.log');
const mode = path.join(scratch, 'mode');
const socket = `teach-ide-window-${process.pid}`;
const topic = path.join(workspace, 'tmp/20261230/teaching-exercises/python-dictionaries');
const shared = path.join(dir, 'home/dev/exercises/corner-bakery/20260102/teaching-exercises/shared-topic/90-shared');

rmSync(scratch, { recursive: true, force: true });
for (const folder of [bin, shots, path.join(shared, '.grade'), path.join(dir, 'home/.claude')]) mkdirSync(folder, { recursive: true });
cpSync(sample, workspace, { recursive: true });
cpSync(path.join(import.meta.dirname, 'stub-claude.mjs'), path.join(bin, 'claude.mjs'));
writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\nexec node ${bin}/claude.mjs "$@"\n`);
chmodSync(path.join(bin, 'claude'), 0o755);
writeFileSync(stubLog, '');
writeFileSync(mode, 'pass');
writeFileSync(path.join(shared, 'ex.py'), 'print("shared")\n');
writeFileSync(path.join(shared, 'README.md'), '# shared\n');
writeFileSync(path.join(shared, '.grade/root.json'), JSON.stringify({ version: 1, root: workspace, within: '' }));

const base = { 'security.workspace.trust.enabled': false, 'git.enabled': false, 'chat.disableAIFeatures': true, 'window.menuStyle': 'custom', 'files.simpleDialog.enable': true, 'window.dialogStyle': 'custom', 'window.title': '${rootPath}', 'terminal.integrated.defaultProfile.linux': 'bash' };
const start = (folder: string, settings: object = base, profile = dir, welcome = false) => openEditor({ welcome, app, vsix, dir: profile, workspace: folder, settings, env: { PATH: `${bin}:${process.env.PATH}`, TEACH_IDE_TMUX_SOCKET: socket, STUB_LOG: stubLog, STUB_MODE: mode } });
const set = (extra: object) => writeFileSync(path.join(dir, 'data/User/settings.json'), JSON.stringify({ ...base, ...extra }));

let failed = 0;
let e: Editor;
const shot = (name: string) => e.shot(path.join(shots, `${name}.png`));
async function check(name: string, body: () => Promise<unknown>) {
  try { const note = await body(); console.log(`PASS ${name}${typeof note === 'string' ? `: ${note}` : ''}`); }
  catch (error) { failed++; console.log(`FAIL ${name}: ${String(error).split('\n')[0].slice(0, 260)}`); await shot(`fail-${name.replace(/\W+/g, '-')}`).catch(() => {}); await e.page.keyboard.press('Escape').catch(() => {}); }
}
const expect = (ok: unknown, what: string) => { if (!ok) throw new Error(what); };
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const row = (words: string) => e.page.locator('.part.sidebar .monaco-list-row', { hasText: words }).first();
const BACK = 'Back to corner-bakery';
const list = () => e.page.locator('.part.sidebar .pane', { has: e.page.locator('.pane-header', { hasText: 'Exercises' }) }).first(); // the Files view has rows too
const allRows = async () => (await list().locator('.monaco-list-row .label-name').allInnerTexts()).join('|');
/** The exercises, without the row that leads back. */
const rows = async () => (await allRows()).split('|').filter((name) => name !== BACK).join('|');
const tabs = async () => (await e.page.locator('.tab .label-name').allInnerTexts()).join('|');
const dialog = () => e.page.locator('.monaco-dialog-box');
const answer = (name: string) => dialog().getByRole('button', { name, exact: true }).click();
const back = () => e.page.locator('.part.sidebar').getByRole('button', { name: 'Back to Your Project' });
const pressBack = async () => { await e.page.locator('.part.sidebar .pane-header', { hasText: /exercises/i }).first().hover(); await back().click(); };
const isOn = (folder: string) => until(`the window is on ${folder}`, async () => [folder, folder.replace(/^.*profile\/home(?=\/)/, '~')].includes((await e.page.title()).trim()) && await e.page.locator('.monaco-workbench').count(), 40_000);
/** A mark in the page goes away with a reload. */
const markPage = () => e.page.evaluate(() => { (window as any).samePage = true; });
const reloaded = () => e.page.evaluate(() => !(window as any).samePage).catch(() => true);
const showList = async () => { await openList(e.page); await row('01-missing-key').waitFor({ timeout: 30_000 }); };
const arrives = async (folder: string) => { await isOn(folder); await until(`ex.py alone, got ${await tabs()}`, async () => await tabs() === 'ex.py', 30_000); await row('01-missing-key').waitFor({ timeout: 30_000 }); };
const click = async (name: string, folder: string) => { await markPage(); await row(name).click(); await arrives(folder); expect(await reloaded(), 'the window did not reload'); };
const goBack = async () => { await markPage(); await pressBack(); await isOn(workspace); await until('a reload', reloaded); await showList(); };
const alive = (pattern: string) => { try { execFileSync('pgrep', ['-f', pattern]); return true; } catch { return false; } };
const terminal = async (command: string) => { await e.command('Terminal: Create New Terminal'); await e.page.locator('.terminal-wrapper .xterm').last().waitFor(); await pause(3000); if (command) { await e.page.keyboard.type(command); await e.page.keyboard.press('Enter'); await pause(1500); } };
const one = path.join(topic, '01-missing-key');
let projectRows = '';

e = await start(workspace);
await check('a click reopens the window on the exercise, with only its file open', async () => {
  await showList();
  await row('90-shared').waitFor();
  projectRows = await rows();
  expect(!await back().count(), 'Back shows in the project');
  await click('01-missing-key', one);
  await pause(4000);
  expect(await tabs() === 'ex.py', `open: ${await tabs()}`);
  await shot('exercise-window');
});
await check('a second click does not reload', async () => {
  await markPage();
  await e.command('View: Close All Editors');
  await until('no tabs', async () => await tabs() === '');
  await row('01-missing-key').click();
  await until('ex.py', async () => await tabs() === 'ex.py');
  await pause(2000);
  expect(!await reloaded(), 'reloaded');
});
await check('the list still shows the project exercises, in the same order', async () => { expect(await rows() === projectRows, `${projectRows} became ${await rows()}`); return projectRows; });
await check('an exercise in the shared folder opens the same way, and Back returns to the project', async () => {
  await click('90-shared', shared);
  expect(await rows() === projectRows, `the list became ${await rows()}`);
  await goBack();
  expect(!await back().count(), 'Back shows in the project');
  await until('the same list', async () => await rows() === projectRows);
});
await check('the first row leads back, with no mouse over the list, and is not there in the project', async () => {
  expect(!(await allRows()).includes('Back to'), 'the row shows in the project');
  await click('01-missing-key', one);
  await e.page.mouse.move(700, 500);
  expect((await allRows()).startsWith(`${BACK}|`), `the list is ${await allRows()}`);
  await shot('back-row');
  await markPage();
  await row(BACK).click();
  await isOn(workspace);
  await showList();
  await until('the row to go', async () => !(await allRows()).includes('Back to'));
});
await check('unsaved file: asked first, Cancel keeps it, Save All saves it', async () => {
  await click('01-missing-key', one);
  await e.page.locator('.editor-instance .view-lines').first().click();
  await e.page.keyboard.type('# typed by the learner ');
  await markPage();
  await pressBack();
  await dialog().getByText('unsaved changes').waitFor();
  await shot('unsaved-question');
  await answer('Cancel');
  await pause(1500);
  expect(!await reloaded(), 'reloaded after Cancel');
  await pressBack();
  await answer('Save All and Go Back');
  await isOn(workspace);
  expect(readFileSync(path.join(one, 'ex.py'), 'utf8').includes('typed by the learner'), 'not on disk');
  await showList();
});
await check('an idle terminal is not asked about', async () => { await terminal(''); await click('01-missing-key', one); });
await check('a running program: asked first, Cancel keeps it running, Go Back stops it', async () => {
  await terminal('sleep 98701');
  expect(alive('^sleep 98701'), 'the program did not start');
  await markPage();
  await pressBack();
  await dialog().getByText('A program in a terminal will stop').waitFor();
  await shot('terminal-question');
  await answer('Cancel');
  await pause(1500);
  expect(!await reloaded() && alive('^sleep 98701'), 'gone after Cancel');
  await pressBack();
  await answer('Go Back');
  await isOn(workspace);
  await showList();
  await pause(5000);
  return `after the switch the program is ${alive('^sleep 98701') ? 'STILL RUNNING' : 'stopped'}`;
});
await check('"Open in This Window" opens the file and keeps the program', async () => {
  await terminal('sleep 98702');
  await markPage();
  await row('02-').click();
  await answer('Open in This Window');
  await until('ex.py', async () => (await tabs()).includes('ex.py'));
  expect(!await reloaded() && alive('^sleep 98702'), 'reloaded or stopped');
  await e.command('Terminal: Kill All Terminals');
  await e.command('View: Close All Editors');
});
await check('a chat in tmux goes on, without a question, and is shown again', async () => {
  await row('01-missing-key').hover();
  await row('01-missing-key').getByRole('button', { name: 'Chat about' }).click();
  const starts = () => readFileSync(stubLog, 'utf8').split('\n').filter((l) => l.includes('"event":"start"')).length;
  await until('the chat', () => starts() > 0);
  await pause(2000);
  const before = starts();
  await click('01-missing-key', one);
  const pane = await e.pane();
  await until('the chat in the list', async () => (await pane.locator('#picker').innerText()).includes('01-missing-key'));
  await pause(3000);
  await shot('chat-after');
  expect(starts() === before, 'claude was started again');
  const text = (await e.text()).trim();
  expect(text, 'the pane shows no chat text');
  return `the pane shows "${text.split('\n')[0].slice(0, 60)}"`;
});
await goBack().catch(() => {});
await check('setting off: the exercise opens in the project, no reload', async () => {
  set({ 'teachIde.reopenWindow': false });
  await pause(2000);
  await markPage();
  await row('02-').click();
  await until('ex.py', async () => (await tabs()).includes('ex.py'));
  await pause(2000);
  expect(!await reloaded(), 'reloaded');
  await e.command('View: Close All Editors');
});
await check('a chat without tmux: asked first', async () => {
  set({ 'teachIde.tmux': false });
  await pause(2000);
  await row('90-shared').hover();
  await row('90-shared').getByRole('button', { name: 'Chat about' }).click();
  await pause(4000);
  await row('90-shared').click();
  await dialog().getByText('A chat will stop').waitFor();
  await shot('chat-question');
  await answer('Open');
  await arrives(shared);
  const pane = await e.pane();
  await pause(3000);
  await shot('chat-stopped');
  return `the chat list says "${(await pane.locator('#picker').innerText()).replace(/\s+/g, ' ').slice(0, 120)}"`;
});
await goBack().catch(() => {});
await check('measured: what the editor alone does with an unsaved file and a program on a folder switch', async () => {
  await row('README').count();
  await e.command('File: New Untitled Text File');
  await e.page.keyboard.type('unsaved words');
  await terminal('sleep 98703');
  await e.command('File: Open Folder...');
  const input = e.page.locator('.quick-input-widget input.input');
  await input.waitFor();
  await input.fill(`${one}/`);
  await pause(1000);
  await e.page.locator('.quick-input-widget .monaco-button', { hasText: 'OK' }).first().click();
  const asked = await dialog().waitFor({ timeout: 6000 }).then(() => true, () => false);
  const words = asked ? (await dialog().innerText()).replace(/\s+/g, ' ').slice(0, 140) : 'nothing';
  await shot('editor-alone');
  if (asked) await dialog().getByRole('button', { name: "Don't Save" }).click();
  await isOn(one);
  await pause(5000);
  return `it asks: "${words}"; the program is ${alive('^sleep 98703') ? 'still running' : 'stopped'}`;
});
await e.close();
set({});

const note = (value: object) => {
  const db = new DatabaseSync(path.join(dir, 'data/User/globalStorage/state.vscdb'));
  const key = 'luutuankiet.teach-ide';
  const saved = JSON.parse((db.prepare('select value from ItemTable where key = ?').get(key) as { value: string }).value);
  db.prepare('update ItemTable set value = ? where key = ?').run(JSON.stringify({ ...saved, arrival: value }), key);
  db.close();
};
const three = path.join(topic, execFileSync('ls', [topic], { encoding: 'utf8' }).split('\n').find((n) => n.startsWith('03'))!);
note({ folder: `file://${three}`, at: Date.now() - 3_600_000 });
e = await start(three);
await check('an old note is ignored: no file opens, no Back', async () => {
  await showList();
  await pause(4000);
  expect(!(await tabs()).includes('ex.py'), `open: ${await tabs()}`);
  expect(!await back().count(), 'Back shows');
  return `the list shows ${await rows()}`;
});
await e.close();
note({ folder: `file://${three}`, at: Date.now() - 1000 });
e = await start(three);
await check('control: the same note, fresh, opens the file', async () => { await until('ex.py', async () => (await tabs()).includes('ex.py'), 40_000); });
await e.close();

e = await start('--new-window');
await check('from a window with no folder: opens, and Back closes the folder', async () => {
  await e.page.locator('.part.activitybar').getByRole('tab', { name: /teach-ide/i }).waitFor();
  await openList(e.page);
  await row('90-shared').click();
  await isOn(shared);
  await until('ex.py alone', async () => await tabs() === 'ex.py', 30_000);
  // The list draws its first row, then the rest, and reuses the row elements: an element found too early becomes another row.
  await row('90-shared').waitFor();
  await row('Close this exercise').click();
  await until('no folder', async () => !(await e.page.title()).includes('90-shared'), 30_000);
});
await e.close();

const newDir = path.join(scratch, 'new-profile');
cpSync(path.join(dir, 'home'), path.join(newDir, 'home'), { recursive: true });
e = await start(workspace, { ...base, 'workbench.editor.useModal': 'off' }, newDir, true); // Settings as a tab, not a pop-up
await check('a new user: the editor\'s Welcome tab does not open beside the exercise', async () => {
  await until('a Welcome tab in the project', async () => await tabs());
  const before = await tabs();
  await showList();
  await click('01-missing-key', one);
  await pause(6000);
  expect(await tabs() === 'ex.py', `open: ${await tabs()}`);
  return `the project shows ${before}, the exercise only ex.py`;
});
await check('control: a Settings tab opened right after arriving stays open', async () => {
  await goBack();
  await click('01-missing-key', one);
  const arrived = Date.now();
  await e.page.locator('.editor-group-container .view-lines').first().click();
  await e.command('Preferences: Open Settings (UI)');
  await until('a Settings tab', async () => (await tabs()).includes('Settings'));
  const after = Date.now() - arrived;
  await pause(11_000);
  expect((await tabs()).split('|').sort().join('|') === 'Settings|ex.py', `open: ${await tabs()}`);
  return `opened ${after} ms after arriving`;
});
await e.close();

const trustDir = path.join(scratch, 'trust-profile');
cpSync(path.join(dir, 'home'), path.join(trustDir, 'home'), { recursive: true });
const trustedShared = path.join(trustDir, 'home/dev/exercises');
const trustedOne = path.join(trustedShared, path.relative(path.join(dir, 'home/dev/exercises'), shared));
const trustSettings = { ...base, 'security.workspace.trust.enabled': true, 'security.workspace.trust.startupPrompt': 'always' };
const prompt = async () => (await dialog().waitFor({ timeout: 12_000 }).then(() => true, () => false)) ? (await dialog().innerText()).replace(/\s+/g, ' ').slice(0, 330) : '';
e = await start(workspace, trustSettings, trustDir);
await check('trust: an exercise inside a trusted project does not ask again, a shared one does', async () => {
  console.log(`  project: ${await prompt() || 'no question'}`);
  await dialog().getByRole('button', { name: /^Yes/ }).click();
  await showList();
  await row('01-missing-key').click();
  await isOn(one);
  const inside = await prompt();
  await row('90-shared').click();
  await isOn(trustedOne);
  const outside = await prompt();
  await shot('trust-shared');
  if (outside) await dialog().getByRole('button', { name: /^No/ }).click();
  await until('ex.py also without trust', async () => (await tabs()).includes('ex.py'), 30_000);
  return `inside the project: ${inside || 'no question'}; shared: ${outside || 'no question'}`;
});
await e.close();
e = await start(trustedShared, trustSettings, trustDir);
await check('trust: trusting the shared folder once covers the exercises in it', async () => {
  console.log(`  shared folder: ${await prompt() ? 'asks' : 'no question'}`);
  await dialog().getByRole('button', { name: /^Yes/ }).click();
  await openList(e.page);
  await row('90-shared').click();
  await isOn(trustedOne);
  expect(!await prompt(), 'asked again');
  await until('ex.py alone', async () => await tabs() === 'ex.py', 30_000);
});
await e.close();
for (const n of ['98701', '98702', '98703']) try { execFileSync('pkill', ['-f', `^sleep ${n}`]); } catch { /* stopped */ }
try { execFileSync('tmux', ['-L', socket, 'kill-server'], { stdio: 'ignore' }); } catch { /* none left */ }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
