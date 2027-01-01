// An exercise made with the plugin's own scripts, with its task in the top comment and no README, opens in a real editor.
// Usage: node --experimental-strip-types test/one-file.e2e.ts <editor folder> <vsix> <scratch folder> <screenshot folder> <folder with ex.py and check.py>
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { openEditor, openList, until } from './editor.ts';

const [app, vsix, scratch, shots, sample] = process.argv.slice(2).map((p) => path.resolve(p));
const teach = path.resolve(import.meta.dirname, '../../plugin/skills/teach-ide/scripts/teach');
const [dir, project, bin] = ['editor', 'tea-shop', 'bin'].map((name) => path.join(scratch, name));
const home = path.join(dir, 'home');

rmSync(scratch, { recursive: true, force: true });
for (const folder of [home, project, bin, shots]) mkdirSync(folder, { recursive: true });
cpSync(path.join(import.meta.dirname, 'stub-claude.mjs'), path.join(bin, 'claude.mjs'));
writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\nexec node ${bin}/claude.mjs "$@"\n`);
chmodSync(path.join(bin, 'claude'), 0o755);

// The plugin's half: its own command makes the folder.
const made = execFileSync(teach, ['new', '--project', project, '--new', 'jobs/01-run-twice'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home } });
const exercise = /^made: (.+)$/m.exec(made)![1];
copyFileSync(path.join(sample, 'ex.py'), path.join(exercise, 'ex.py'));
copyFileSync(path.join(sample, 'check.py'), path.join(exercise, '.grade/check.py'));
writeFileSync(path.join(exercise, '.grade/lesson.json'), JSON.stringify({ version: 1, entry: 'ex.py', principle: 'A job that may restart must be safe to run twice.', pattern: 'idempotency: remember what was done and skip it', difficulty: 'intro', minutes: 5 }));
if (existsSync(path.join(exercise, 'README.md'))) throw new Error('the plugin made a README');

const settings = { 'security.workspace.trust.enabled': false, 'git.enabled': false, 'chat.disableAIFeatures': true, 'window.menuStyle': 'custom', 'teachIde.tmux': false, 'extensions.ignoreRecommendations': true };
const e = await openEditor({ app, vsix, dir, workspace: project, settings, scale: 2, env: { PATH: `${bin}:${process.env.PATH}`, STUB_MODE: path.join(scratch, 'mode') } });
const shot = (name: string) => e.shot(path.join(shots, `${name}.png`));
const code = () => e.page.locator('.editor-group-container .view-lines').first().innerText().then((text) => text.replace(/\u00a0/g, ' ')).catch(() => '');
const position = (where: string) => until(where, async () => (await e.page.locator('.part.statusbar').innerText()).includes(where));
const row = () => e.page.locator('.part.sidebar .monaco-list-row', { hasText: '01-run-twice' }).first();

try {
  await openList(e.page);
  await row().click();
  await until('the row back to the project', async () => (await e.page.locator('.part.sidebar').innerText()).includes('Back to tea-shop'), 60_000);
  await until('the top comment', async () => { const text = await code(); return text.includes('Story') && text.includes('A tea shop sends one order file'); }, 60_000);
  console.log('PASS the entry file opens with its top comment in view');
  await e.page.waitForTimeout(3000); // the chat pane and the file list come last
  await shot('files');

  await e.page.locator('.editor-group-container .view-lines').first().click();
  await e.page.keyboard.press('Control+End');
  await until('the end of the file', async () => !(await code()).includes('Story'));
  await row().click({ button: 'right' });
  const item = e.page.locator('.monaco-menu').getByText('Open README');
  await item.waitFor();
  await e.page.waitForTimeout(600); // the editor ignores a click right after the menu opens
  await shot('open-readme');
  await item.click();
  await position('Ln 1, Col 1');
  await until('the top comment again', async () => (await code()).includes('Story'));
  console.log('PASS Open README goes to line 1 of the entry file');
} catch (error) {
  console.log(`FAIL ${String(error).split('\n')[0]}`);
  await shot('fail');
  process.exitCode = 1;
} finally { await e.close(); }
