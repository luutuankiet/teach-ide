// The exercise half, end to end, in a real editor with the packaged .vsix and the stub claude.
// Usage: node --experimental-strip-types test/exercises.e2e.ts <editor folder> <vsix> <scratch folder> <screenshot folder> <sample folder with exercises>
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { openEditor, until, type Editor } from './editor.ts';

const [app, vsix, scratch, shots, sample] = process.argv.slice(2).map((p) => path.resolve(p));
const dir = path.join(scratch, 'profile');
const workspace = path.join(scratch, 'corner-bakery');
const empty = path.join(scratch, 'empty-folder');
const bin = path.join(scratch, 'bin');
const mode = path.join(scratch, 'mode');
const stubLog = path.join(scratch, 'stub.log');
const claudeSettings = path.join(dir, 'home/.claude/settings.json');
const socket = `teach-ide-e2e-${process.pid}`;

rmSync(scratch, { recursive: true, force: true });
for (const folder of [bin, empty, path.dirname(claudeSettings), shots]) mkdirSync(folder, { recursive: true });
cpSync(sample, workspace, { recursive: true });
cpSync(path.join(import.meta.dirname, 'stub-claude.mjs'), path.join(bin, 'claude.mjs'));
writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\nexec node ${bin}/claude.mjs "$@"\n`);
chmodSync(path.join(bin, 'claude'), 0o755);
cpSync(path.join(import.meta.dirname, 'fixtures/gh-md-editor-config'), path.join(dir, 'home/.config/gh-md-editor'), { recursive: true });
writeFileSync(claudeSettings, '{"model":"mine"}');

const topic = path.join(workspace, 'tmp/20261230/teaching-exercises/python-dictionaries');
const attempts = (name: string) => { const file = path.join(topic, name, '.grade/attempts.jsonl'); return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []; };
const events = () => readFileSync(stubLog, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
const setMode = (word: string) => writeFileSync(mode, word);
const settings = { 'security.workspace.trust.enabled': false, 'git.enabled': false, 'chat.disableAIFeatures': true };
const start = (folder: string) => openEditor({ app, vsix, dir, workspace: folder, settings, scale: 2, env: { PATH: `${bin}:${process.env.PATH}`, TEACH_IDE_TMUX_SOCKET: socket, STUB_LOG: stubLog, STUB_MODE: mode } });

let failed = 0;
let e: Editor;
const stopOnFirst = !!process.env.BAIL;
const shot = (name: string) => e.shot(path.join(shots, `${name}.png`));
async function check(name: string, body: () => Promise<unknown>) {
  try { const note = await body(); console.log(`PASS ${name}${typeof note === 'string' ? `: ${note}` : ''}`); }
  catch (error) { failed++; console.log(`FAIL ${name}: ${String(error).split('\n')[0].slice(0, 220)}`); await shot(`fail-${name.replace(/\W+/g, '-')}`).catch(() => {}); if (stopOnFirst) { await e.close(); process.exit(1); } }
}
const expect = (ok: unknown, what: string) => { if (!ok) throw new Error(what); };
const row = (words: string) => e.page.locator('.part.sidebar .monaco-list-row', { hasText: words }).first();
const rowSays = (name: string, words: string, ms = 15_000) => until(`row ${name} says ${words}`, async () => (await row(name).innerText()).includes(words), ms);
const press = async (name: string, button: string) => { await row(name).hover(); await row(name).getByRole('button', { name: button }).click(); };
const toast = (words: string) => e.page.locator('.notification-toast', { hasText: words }).first();
const question = () => e.page.locator('.quick-input-widget', { hasText: 'Install the teach-ide plugin' });
const clear = () => e.command('Notifications: Clear All Notifications');

writeFileSync(stubLog, '');
setMode('pass');
e = await start(empty);
await check('first run: left panel, walkthrough and chat pane are open', async () => {
  await e.page.getByText('No exercises in this folder yet.').waitFor({ timeout: 30_000 });
  await e.page.getByText('From nothing to your first checked exercise.').first().waitFor();
  await e.pane();
});
await check('the plugin question is at the top and does not cover the pane input', async () => {
  await question().waitFor({ timeout: 30_000 });
  await shot('first-window');
  const [ask, pane] = [await question().boundingBox(), await e.page.locator('.part.auxiliarybar').boundingBox()];
  expect(ask!.y + ask!.height < pane!.y + pane!.height / 2, 'it reaches the lower half of the pane');
  expect(await e.page.locator('.notification-toast', { hasText: 'plugin' }).count() === 0, 'a notification asks as well');
  await question().locator('.monaco-list-row', { hasText: 'Not now' }).click();
});
await check('the walkthrough ticks the step that is already done', async () => {
  await e.page.locator('.getting-started-step', { hasText: 'Get Claude Code ready' }).locator('.codicon-getting-started-step-checked, .complete').first().waitFor({ timeout: 10_000 });
  await shot('walkthrough');
});
await e.close();

e = await start(workspace);
await check('second start: lists the exercises and does not ask again', async () => {
  // A folder opened for the first time starts on the editor's own Explorer.
  await e.page.locator('.part.activitybar').getByRole('tab', { name: /teach-ide/i }).click();
  await rowSays('python-dictionaries', '0 of 3 passed', 30_000);
  await rowSays('01-missing-key', 'not started');
  await new Promise((done) => setTimeout(done, 5000));
  expect(!await question().isVisible(), 'asked again');
  expect(!events().some((x) => x.event === 'install'), 'installed without consent');
});
await check('roadmaps are listed with their saved marks', async () => {
  await e.page.locator('.part.sidebar .pane-header', { hasText: 'Roadmaps' }).click();
  await row('Python for data work').click();
  await rowSays('Generators', 'done');
  await rowSays('Context managers', 'learning');
  await rowSays('Metaclasses', 'skipped');
  await shot('roadmap');
});
await check('open shows the README preview and the starter file', async () => {
  await row('01-missing-key').click();
  await until('two tabs', async () => { const tabs = (await e.page.locator('.tab .label-name').allInnerTexts()).join('|'); return /README/.test(tabs) && tabs.includes('ex.py') && tabs; });
  await until('rendered README', async () => { for (const f of e.page.frames()) if (await f.locator('.markdown-body h1, h1.code-line').count().catch(() => 0)) return true; });
  await shot('open');
});
await check('check can be cancelled and records nothing', async () => {
  setMode('slow');
  await press('01-missing-key', 'Check solution');
  await rowSays('01-missing-key', 'checking');
  await toast('Checking').getByText('running python3').waitFor();
  await shot('checking');
  await toast('Checking').getByRole('button', { name: 'Cancel' }).click();
  await rowSays('01-missing-key', 'not started');
  expect(attempts('01-missing-key').length === 0, 'an attempt was written');
});
await check('needs work: verdict shown, saved, and marked', async () => {
  setMode('retry');
  await press('01-missing-key', 'Check solution');
  await toast('Almost there').waitFor();
  await rowSays('01-missing-key', 'almost there');
  const [saved] = attempts('01-missing-key');
  expect(saved.event === 'graded' && saved.verdict === 'retry' && saved.session_id && saved.message, JSON.stringify(saved));
  await shot('verdict-retry');
  return JSON.stringify(saved).slice(0, 160);
});
await check('chat about it resumes the check with the exercise folder', async () => {
  await toast('Almost there').getByRole('button', { name: 'Chat about it' }).click();
  await e.see('resumed', 30_000);
  const last = events().filter((x) => x.event === 'start').at(-1);
  expect(last.env.TEACH_IDE_EXERCISE_DIR === path.join(topic, '01-missing-key') && last.env.TEACH_IDE_GRADER === '1', JSON.stringify(last.env));
  expect(last.args.includes(attempts('01-missing-key')[0].session_id), 'another session');
  await shot('chat-about');
  return `note: ${last.env.TEACH_IDE_CHAT_NOTE.slice(0, 200)}`;
});
await check('chat before any check: exercise environment, no repo instructions added', async () => {
  await press('02-count-per-item', 'Chat about');
  const last = await until('a new chat', () => { const x = events().filter((y) => y.event === 'start').at(-1); return x.cwd.endsWith('02-count-per-item') && x; });
  expect(last.env.TEACH_IDE_EXERCISE_DIR.endsWith('02-count-per-item') && !last.env.TEACH_IDE_GRADER, JSON.stringify(last.env));
  expect(!/AGENTS|CLAUDE\.md/.test(JSON.stringify([last.args, last.env])), 'repo instructions added');
  return `note: ${last.env.TEACH_IDE_CHAT_NOTE}`;
});
await check('pass: verdict shown, saved, and marked', async () => {
  setMode('pass');
  await press('01-missing-key', 'Check solution');
  await toast('Passed').waitFor();
  await rowSays('01-missing-key', 'passed, 2 checks');
  await rowSays('python-dictionaries', '1 of 3 passed');
  await shot('verdict-pass');
});
await check('a verdict from a chat refreshes the row', async () => {
  const file = path.join(topic, '02-count-per-item/.grade/attempts.jsonl');
  writeFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), event: 'graded', verdict: 'pass', message: 'Good.' })}\n`, { flag: 'a' });
  await rowSays('02-count-per-item', 'passed');
});
await clear();
await check('a grader without a verdict, and signed out, say so and record nothing', async () => {
  setMode('unreadable');
  await press('03-sort-by-value', 'Check solution');
  await toast('without a result').waitFor();
  await clear();
  setMode('signed-out');
  await press('03-sort-by-value', 'Check solution');
  await toast('not signed in').waitFor();
  await shot('error');
  expect(attempts('03-sort-by-value').length === 0, 'an attempt was written');
  setMode('pass');
});
await clear();
await check('check my setup lists every item', async () => {
  await e.command('teach-ide: Check my setup');
  const list = e.page.locator('.quick-input-widget', { hasText: 'your setup' });
  await list.getByText('Exercises').first().waitFor();
  await shot('setup');
  const text = (await list.innerText()).replace(/\s+/g, ' ');
  expect(['Claude Code', 'Signed in', 'plugin', 'Links and copying', 'tmux', '3 found'].every((w) => text.includes(w)), text);
  await e.page.keyboard.press('Escape');
});
await check('set up teach-ide opens the walkthrough, try links and copying shows the sample', async () => {
  await e.command('teach-ide: Set up teach-ide');
  await e.page.getByText('From nothing to your first checked exercise.').first().waitFor();
  for (const title of ['Open a chat on the right', 'Make a first exercise']) await e.page.locator('.getting-started-step', { hasText: title }).locator('.codicon.complete').first().waitFor({ timeout: 10_000 });
  await e.page.waitForTimeout(1500); // the walkthrough takes the focus as it opens, which closes the command palette
  await e.command('teach-ide: Try links and copying');
  await until('the sample', async () => /sample/.test(await e.text()));
  await shot('sample');
});
await check('the install button installs the plugin, and Claude settings stay as they were', async () => {
  await e.command('teach-ide: Install the Claude Code plugin');
  await toast('plugin is installed').waitFor();
  expect(readFileSync(claudeSettings, 'utf8') === '{"model":"mine"}', 'settings.json changed');
  return events().find((x) => x.event === 'install').args.join(' ');
});
await e.close();
try { execFileSync('tmux', ['-L', socket, 'kill-server'], { stdio: 'ignore' }); } catch { /* none left */ }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
