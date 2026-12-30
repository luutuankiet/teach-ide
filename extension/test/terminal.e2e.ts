// Links of a claude started by hand in the editor's own terminal, end to end, with the packaged .vsix and the stub claude.
// Usage: node --experimental-strip-types test/terminal.e2e.ts <editor folder> <vsix> <scratch folder> <screenshot folder>
import { chmodSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { openEditor, until, type Editor } from './editor.ts';

const [app, vsix, scratch, shots] = process.argv.slice(2).map((p) => path.resolve(p));
const dir = path.join(scratch, 'profile');
const workspace = path.join(scratch, 'corner-bakery');
const otherWorkspace = path.join(scratch, 'flower-shop');
const bin = path.join(scratch, 'bin');
const stubLog = path.join(scratch, 'stub.log');

rmSync(scratch, { recursive: true, force: true });
for (const folder of [bin, workspace, otherWorkspace, shots]) mkdirSync(folder, { recursive: true });
cpSync(path.join(import.meta.dirname, 'stub-claude.mjs'), path.join(bin, 'claude.mjs'));
writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\nexec node ${bin}/claude.mjs "$@"\n`);
chmodSync(path.join(bin, 'claude'), 0o755);
writeFileSync(path.join(workspace, 'solution.py'), Array.from({ length: 12 }, (_, i) => `line_${i + 1} = ${i + 1}\n`).join(''));
writeFileSync(path.join(otherWorkspace, 'solution.py'), Array.from({ length: 12 }, (_, i) => `flower_${i + 1} = ${i + 1}\n`).join(''));
writeFileSync(stubLog, '');

const settings = { 'security.workspace.trust.enabled': false, 'git.enabled': false, 'chat.disableAIFeatures': true, 'terminal.integrated.gpuAcceleration': 'off' };
const base = { app, dir, workspace, settings, scale: 2, env: { PATH: `${bin}:${process.env.PATH}`, STUB_LOG: stubLog, STUB_PLAIN: '1' } };
const start = () => openEditor({ ...base, vsix });
const starts = () => readFileSync(stubLog, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((x) => x.event === 'start');

let failed = 0;
let e: Editor;
let questions = 0;
const shot = (name: string, target: Editor = e) => target.shot(path.join(shots, `${name}.png`));
async function check(name: string, body: () => Promise<unknown>) {
  try { const note = await body(); console.log(`PASS ${name}${typeof note === 'string' ? `: ${note}` : ''}`); }
  catch (error) { failed++; console.log(`FAIL ${name}: ${String(error).split('\n')[0].slice(0, 220)}`); await shot(`fail-${name.replace(/\W+/g, '-')}`).catch(() => {}); }
}
const expect = (ok: unknown, what: string) => { if (!ok) throw new Error(what); };
const terminal = (target: Editor = e) => target.page.locator('.terminal-wrapper.active .xterm-screen').last();

/** Waits until the shell can take a command: keys typed before that are cut up by its greeting. */
const prompt = (target: Editor) => until('the shell prompt', async () => /[$#%>]\s*$/.test((await terminal(target).locator('.xterm-rows').innerText()).replace(/\u00a0/g, ' ').trimEnd()));
/** Runs claude in the terminal that is open and returns what the stub logged about its start. */
async function runClaude(target: Editor = e) {
  const before = starts().length;
  await prompt(target);
  await terminal(target).click();
  await target.page.keyboard.type('claude');
  await target.page.keyboard.press('Enter');
  return until('claude started', () => starts()[before]);
}
const ours = (env: Record<string, string>) => Object.keys(env).filter((name) => name.startsWith('TEACH_IDE')).sort().join(' ');
const code = (target: Editor) => target.page.locator('.editor-instance .view-lines').first().innerText();
/** Ctrl+clicks the link, answers what the editor asks, and returns the questions. */
async function followLink(target: Editor = e) {
  const dialog = target.page.locator('.monaco-dialog-box');
  const notice = target.page.locator('.notification-toast, .notifications-center .notification-list-item', { hasText: 'links with the scheme' });
  const link = terminal(target).locator('.xterm-rows span', { hasText: 'solution.py:7' }).last();
  await link.waitFor();
  const box = (await link.boundingBox())!; // by position: a layer of the terminal lies over the text
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const click = async () => {
    await target.page.mouse.move(x - 30, y + 40);
    await target.page.mouse.move(x, y, { steps: 6 });
    await target.page.locator('.terminal-hover-target').waitFor(); // the terminal knows the link now
    await target.page.keyboard.down('Control');
    await target.page.waitForTimeout(300);
    await target.page.mouse.move(x + 2, y, { steps: 2 });
    await target.page.waitForTimeout(500);
    await target.page.mouse.click(x + 2, y, { delay: 80 });
    await target.page.keyboard.up('Control');
  };
  await click();
  const asked: string[] = [];
  await until('solution.py at line 7', async () => {
    if (/solution\.py.*Ln 7/.test(await target.place())) return true;
    for (const question of [dialog, notice]) {
      if (!await question.count()) continue;
      asked.push((await question.first().innerText()).replace(/\s+/g, ' ').trim());
      await shot(`question-${++questions}`, target);
      await question.first().getByRole('button', { name: /^(Open|Allow)/ }).first().click();
      await target.page.waitForTimeout(500);
    }
    return false;
  }).catch(async (error) => {
    await target.command('Notifications: Show Notifications');
    await target.page.waitForTimeout(700);
    await shot(`notifications-${++questions}`, target);
    throw new Error(`${error.message}; asked ${JSON.stringify(asked)}; notifications: ${(await target.page.locator('.notifications-center').innerText().catch(() => '')).replace(/\s+/g, ' ')}`);
  });
  return asked;
}

e = await start();
await e.pane().catch(() => {});
await e.page.keyboard.press('Escape');
await check('claude in a new terminal gets the link address, and nothing that marks one of our chats', async () => {
  await e.command('Terminal: Create New Terminal');
  await terminal().waitFor();
  const { env } = await runClaude();
  const names = ours(env);
  expect(names === 'TEACH_IDE_LINK_BASE TEACH_IDE_NODE', names);
  return env.TEACH_IDE_LINK_BASE;
});
await check('a click on the link opens the file at its line', async () => {
  const asked = await followLink();
  await shot('link-opened');
  return `the editor asked ${JSON.stringify(asked)}`;
});
await check('a second click', async () => {
  await e.command('View: Close All Editors');
  return `the editor asked ${JSON.stringify(await followLink())}`;
});
await e.command('View: Close All Editors');
const other = await e.secondWindow(otherWorkspace);
await check('with two windows, each link opens the file in the window it was clicked in', async () => {
  await other.page.bringToFront();
  await other.pane().catch(() => {});
  await other.command('Terminal: Create New Terminal');
  await terminal(other).waitFor();
  await runClaude(other);
  await followLink(other).catch(async (error) => { await shot('two-windows-first', e); await shot('two-windows-second', other); throw new Error(`second window: ${error.message}; the first shows "${await e.place()}"`); });
  expect(/flower_7/.test(await code(other)), `the second window shows ${await other.place()} of another folder`);
  expect(!/solution/.test(await e.place()), `the first window opened ${await e.place()} too`);
  await other.command('View: Close All Editors');
  await e.page.bringToFront();
  await followLink(e).catch(async (error) => { await shot('two-windows-first', e); await shot('two-windows-second', other); throw new Error(`first window: ${error.message}; the second shows "${await other.place()}"`); });
  expect(/line_7/.test(await code(e)), `the first window shows ${await e.place()} of another folder`);
  expect(!/solution/.test(await other.place()), `the second window opened ${await other.place()} too`);
});
await e.close();

e = await start();
await check('a terminal the editor restores before the extension runs has the address too', async () => {
  await terminal().waitFor({ timeout: 30_000 });
  await e.page.waitForTimeout(2000);
  const { env } = await runClaude();
  await shot('restored');
  expect(env.TEACH_IDE_LINK_BASE && env.TEACH_IDE_NODE, JSON.stringify(env));
});
await e.close();

e = await openEditor({ ...base, dir: path.join(scratch, 'late-profile') });
await check('a terminal that was in use before teach-ide was installed has no address, a new one has it', async () => {
  await e.command('Terminal: Create New Terminal');
  await terminal().waitFor();
  await prompt(e);
  await terminal().click();
  await e.page.keyboard.type('echo in use');
  await e.page.keyboard.press('Enter');
  e.install(vsix);
  await e.pane().catch(() => {});
  await e.page.waitForTimeout(3000);
  const old = ours((await runClaude()).env);
  await shot('old-terminal');
  await e.command('Terminal: Create New Terminal');
  await until('the second terminal', async () => await e.page.locator('.part.panel .monaco-list-row').count() === 2);
  const fresh = ours((await runClaude()).env);
  await shot('new-terminal-after-install');
  const seen = `old terminal: "${old}", new terminal: "${fresh}"`;
  expect(old === '' && fresh === 'TEACH_IDE_LINK_BASE TEACH_IDE_NODE', seen);
  return seen;
});
await e.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
