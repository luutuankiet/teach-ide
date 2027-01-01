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
const settings = { 'security.workspace.trust.enabled': false, 'git.enabled': false, 'chat.disableAIFeatures': true, 'window.menuStyle': 'custom', 'files.simpleDialog.enable': true, 'window.dialogStyle': 'custom', 'teachIde.reopenWindow': false }; // window.e2e.ts covers the reopening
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
/** The frame of the open result page, once it says these words. */
const result = (words: string) => until(`a result page with "${words}"`, async () => {
  for (const frame of e.page.frames()) if ((await frame.locator('main #title').allInnerTexts().catch(() => []))[0]?.includes(words)) return frame;
});
const noResult = () => until('no result page', async () => { for (const frame of e.page.frames()) if (await frame.locator('main #title').count().catch(() => 0)) return false; return true; });
/** Escape closes the result, and the next key goes into the exercise file. */
const escapeAndType = async () => {
  await e.page.waitForTimeout(700);
  await e.page.keyboard.press('Escape');
  await noResult();
  await e.page.waitForTimeout(500);
  await e.page.keyboard.type('QZ');
  await until('typing in ex.py', async () => await frontTab() === 'ex.py' && (await group(0).locator('.view-lines').innerText()).includes('QZ'), 5000);
  for (let i = 0; i < 2; i++) await e.page.keyboard.press('Backspace');
};
const question = () => e.page.locator('.quick-input-widget', { hasText: 'Install the teach-ide plugin' });
const tabs = async () => (await e.page.locator('.tab .label-name').allInnerTexts()).join('|');
const group = (n: number) => e.page.locator('.editor-group-container').nth(n);
/** What the check button says in an editor's title bar and at the bottom right; '' where there is none. */
const button = async (n = 0) => {
  const [title, status] = [group(n).locator('.editor-actions .action-item', { hasText: /Check/ }), e.page.locator('.statusbar-item', { hasText: /Check/ })];
  const say = async (place: typeof title) => ((await place.allInnerTexts())[0] ?? '').trim(); // innerText() would wait for one that just went away
  return { title: await say(title), status: await say(status) };
};
const buttonSays = (words: string, n = 0) => until(`the button says "${words}"`, async () => { const b = await button(n); return b.title === words && b.status === words; }).catch(async (error) => { throw new Error(`${error.message}, got ${JSON.stringify(await button(n))}`); });
const frontTab = async () => (await e.page.locator('.editor-group-container.active .tab.active .label-name').allInnerTexts())[0] ?? '';
/** Opens a file by name on the focused side. Enter sometimes comes before the list is ready, so it looks at the tab and tries again. */
const openByName = async (file: string) => {
  for (let left = 3; left; left--) {
    await e.page.keyboard.press('Control+P');
    await e.page.locator('.quick-input-widget input.input').fill(file);
    await e.page.locator('.quick-input-list .monaco-list-row', { hasText: file }).first().waitFor();
    await e.page.waitForTimeout(400);
    await e.page.keyboard.press('Enter');
    if (await until(file, async () => await frontTab() === file, 5000).then(() => true, () => false)) return;
    console.log(`  ${file} did not open, ${left - 1} tries left`);
    await e.page.keyboard.press('Escape');
  }
  throw new Error(`${file} did not open`);
};
const groups = (count: number) => until(`${count} groups`, async () => await e.page.locator('.editor-group-container').count() === count);
/** Both editors show title bar buttons on the focused side only, unless the reader changed workbench.editor.alwaysShowEditorActions. */
const sidesSay = (titles: string[], status: string) => {
  const read = async () => ({ titles: await Promise.all(titles.map(async (_, n) => (await button(n)).title)), status: (await button()).status });
  const wanted = JSON.stringify({ titles, status });
  return until(wanted, async () => JSON.stringify(await read()) === wanted).catch(async (error) => { throw new Error(`${error.message}, got ${JSON.stringify(await read())}`); });
};
/** Closes the tab in front with its own button; the command palette may pick a command that closes more. */
const closeTab = async (n = 0) => {
  const front = group(n).locator('.tab.active');
  await front.hover();
  await front.locator('.tab-actions .action-label').first().click();
};
const clear = () => e.command('Notifications: Clear All Notifications');

writeFileSync(stubLog, '');
setMode('pass');
e = await start(empty);
await check('first run: left panel, walkthrough and chat pane are open', async () => {
  await e.page.getByText('No exercises for this folder yet.').waitFor({ timeout: 30_000 });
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
await check('opening an exercise opens its file alone, with the check button', async () => {
  await row('01-missing-key').click();
  await until('ex.py', async () => (await tabs()).includes('ex.py'));
  await buttonSays('Check solution');
  await e.page.waitForTimeout(1500); // a second tab would come later
  expect(await tabs() === 'ex.py' && await e.page.locator('.editor-group-container').count() === 1, await tabs());
  await shot('open');
});
await check('the README is in the right-click menu, and keeps the button', async () => {
  await row('01-missing-key').click({ button: 'right' });
  const item = e.page.locator('.monaco-menu').getByText('Open README');
  await item.waitFor();
  await e.page.waitForTimeout(600); // the editor ignores a click right after the menu opens
  await item.click();
  await until('rendered README', async () => { for (const f of e.page.frames()) if (await f.locator('.markdown-body h1, h1.code-line').count().catch(() => 0)) return true; });
  await buttonSays('Check solution');
  await shot('readme');
  await closeTab();
  await until('ex.py alone', async () => await tabs() === 'ex.py');
});
await check('without a README, Open README shows the top of the exercise file', async () => {
  const at = path.join(topic, '01-missing-key'), readme = path.join(at, 'README.md'), file = path.join(at, 'ex.py');
  const kept = [readFileSync(readme, 'utf8'), readFileSync(file, 'utf8')];
  rmSync(readme);
  writeFileSync(file, `"""\nStory\n  TOP-OF-TASK\n"""\n${'# filler\n'.repeat(300)}`);
  try {
    const shows = async () => (await group(0).locator('.view-lines').innerText()).includes('TOP-OF-TASK');
    await until('the new text', shows);
    await group(0).locator('.view-lines').click();
    await e.page.keyboard.press('Control+End');
    await until('the end of the file', async () => !await shows());
    await row('01-missing-key').click({ button: 'right' });
    const item = e.page.locator('.monaco-menu').getByText('Open README');
    await item.waitFor();
    await e.page.waitForTimeout(600); // the editor ignores a click right after the menu opens
    await item.click();
    await until('the top of ex.py', shows);
    expect(await tabs() === 'ex.py', await tabs());
    await shot('no-readme');
  } finally { writeFileSync(readme, kept[0]); writeFileSync(file, kept[1]); }
});
await check('the button hides on another file', async () => {
  writeFileSync(path.join(workspace, 'plain-notes.py'), 'print("not an exercise")\n');
  await openByName('plain-notes.py');
  await buttonSays('');
  await shot('other-file');
  await closeTab();
  await buttonSays('Check solution');
});
await check('in a split, the focused side answers for its own file', async () => {
  await e.page.keyboard.press('Control+\\'); // the palette can pick a similar command, such as one that copies the file to the next side
  await groups(2);
  await sidesSay(['', 'Check solution'], 'Check solution');
  await openByName('plain-notes.py');
  await sidesSay(['', ''], '');
  await shot('split-other-file');
  await group(0).locator('.tab.active').click();
  await sidesSay(['Check solution', ''], 'Check solution');
  await shot('split');
});
await check('in a narrow three-way split, the status bar keeps the button', async () => {
  await e.page.keyboard.press('Control+\\');
  await groups(3);
  await until('the status bar button', async () => (await button()).status === 'Check solution');
  await e.page.waitForTimeout(1000);
  const front = e.page.locator('.editor-group-container.active');
  const width = Math.round((await front.boundingBox())!.width);
  const title = (await front.locator('.editor-actions .action-item', { hasText: /Check/ }).allInnerTexts())[0]?.trim() ?? '';
  await shot('split-three');
  let inMenu = false;
  if (!title) {
    await front.locator('.editor-actions .codicon-toolbar-more').click();
    inMenu = await e.page.locator('.monaco-menu').getByText('Check solution').first().waitFor({ timeout: 3000 }).then(() => true, () => false);
    await shot('split-three-menu');
    await e.page.keyboard.press('Escape');
  }
  expect(title === 'Check solution' || inMenu, 'neither in the title bar nor in its menu');
  return `a side ${width} px wide has it in the ${title ? 'title bar' : '"..." menu'}`;
});
await check('closing the splits leaves the exercise with its button', async () => {
  await closeTab(1);
  await groups(2);
  await closeTab(1);
  await until('one tab on the right', async () => await group(1).locator('.tab').count() === 1);
  await closeTab(1);
  await groups(1);
  await buttonSays('Check solution');
});
await check('check can be cancelled and records nothing', async () => {
  setMode('slow');
  await group(0).locator('.editor-actions .action-item', { hasText: 'Check solution' }).click();
  await rowSays('01-missing-key', 'checking');
  await buttonSays('Checking...');
  await toast('Checking').getByText('running python3').waitFor();
  await shot('checking');
  await toast('Checking').getByRole('button', { name: 'Cancel' }).click();
  await rowSays('01-missing-key', 'not started');
  await buttonSays('Check solution');
  expect(attempts('01-missing-key').length === 0, 'an attempt was written');
});
await check('needs work: verdict shown, saved, and marked', async () => {
  setMode('retry');
  await e.page.locator('.statusbar-item', { hasText: 'Check solution' }).click();
  const page = await result('Almost there');
  expect((await page.locator('footer').innerText()).includes('1 check so far') && !await page.locator('canvas').count(), 'tries or confetti');
  await shot('verdict-retry');
  await escapeAndType();
  await buttonSays('Check again');
  await rowSays('01-missing-key', 'almost there');
  const [saved] = attempts('01-missing-key');
  expect(saved.event === 'graded' && saved.verdict === 'retry' && saved.session_id && saved.message, JSON.stringify(saved));
  return JSON.stringify(saved).slice(0, 160);
});
await check('chat about it resumes the check with the exercise folder', async () => {
  await e.page.locator('.statusbar-item', { hasText: 'Check again' }).click();
  await (await result('Almost there')).getByRole('button', { name: 'Chat about it' }).click();
  await e.see('resumed', 30_000);
  const last = events().filter((x) => x.event === 'start').at(-1);
  expect(last.env.TEACH_IDE_EXERCISE_DIR === path.join(topic, '01-missing-key') && last.env.TEACH_IDE_GRADER === '1', JSON.stringify(last.env));
  expect(last.args.includes(attempts('01-missing-key').at(-1).session_id), 'another session');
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
  await group(0).locator('.editor-actions .action-item', { hasText: 'Check again' }).click();
  const page = await result('Passed');
  await shot('verdict-pass');
  const popup = await e.page.locator('.modal-editor-part').count();
  expect(await page.locator('canvas').count() === 1, 'no confetti');
  await page.locator('#close').click();
  await noResult();
  await buttonSays('Check solution');
  await rowSays('01-missing-key', 'passed, 3 checks');
  await rowSays('python-dictionaries', '1 of 3 passed');
  return popup ? 'in the pop-up' : 'in a tab';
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

const sharedHome = path.join(dir, 'home/dev/exercises');
const otherHome = path.join(dir, 'home/practice');
const sharedOne = (home: string, date: string, name: string, project = '') => {
  const at = path.join(home, `corner-bakery/${date}/teaching-exercises/shared-topic`, name);
  mkdirSync(path.join(at, '.grade'), { recursive: true });
  writeFileSync(path.join(at, 'ex.py'), 'print("shared")\n');
  writeFileSync(path.join(at, 'README.md'), `# ${name}\n`);
  writeFileSync(path.join(at, '.grade/root.json'), JSON.stringify({ version: 1, root: project, within: '' }));
  return at;
};
const homeSettings = path.join(dir, 'home/.config/gh-md-editor/settings.json');
const savedHome = () => (existsSync(homeSettings) ? JSON.parse(readFileSync(homeSettings, 'utf8'))['exercises.home'] : undefined);
/** Picks a folder in the editor's own dialog. */
const chooseFolder = async (folder: string) => {
  await choose('Choose a folder');
  const input = e.page.locator('.quick-input-widget input.input');
  await until('the folder dialog', async () => /\//.test(await input.inputValue()));
  await input.fill(`${folder}/`);
  await e.page.waitForTimeout(800);
  await e.page.locator('.quick-input-widget .monaco-button', { hasText: 'Use this folder' }).click();
};
const gone = (words: string) => until(`${words} is gone`, async () => await row(words).count() === 0);
const choose = async (label: string) => {
  await e.command('teach-ide: Choose Exercise Folder');
  await e.page.locator('.quick-input-list .monaco-list-row', { hasText: label }).first().click();
};
setMode('pass');
rmSync(sharedHome, { recursive: true, force: true });
e = await start(workspace);
await check('a shared exercise made for this project shows up by itself, others do not', async () => {
  // The editor may come back on another view; a click on the view in front would hide it.
  const shown = await row('01-missing-key').waitFor({ timeout: 10_000 }).then(() => true, () => false);
  if (!shown) await e.page.locator('.part.activitybar').getByRole('tab', { name: /teach-ide/i }).click();
  await row('01-missing-key').waitFor({ timeout: 30_000 });
  await e.page.waitForTimeout(2000);
  sharedOne(sharedHome, '20260102', '91-not-ours', '/somewhere/else');
  sharedOne(sharedHome, '20260102', '90-shared', workspace);
  await rowSays('90-shared', 'not started', 30_000);
  sharedOne(sharedHome, '20260103', '92-later', workspace);
  await rowSays('92-later', 'not started', 30_000);
  expect(await row('91-not-ours').count() === 0, 'one made for another project is listed');
});
await check('a shared exercise outside the workspace opens, is checked, and has a chat', async () => {
  await row('90-shared').click();
  await buttonSays('Check solution');
  await group(0).locator('.editor-actions .action-item', { hasText: 'Check solution' }).click();
  await (await result('Passed')).locator('#close').click(); // it covers the list
  await noResult();
  await rowSays('90-shared', 'passed', 30_000);
  expect(/"verdict":"pass"/.test(readFileSync(path.join(sharedHome, 'corner-bakery/20260102/teaching-exercises/shared-topic/90-shared/.grade/attempts.jsonl'), 'utf8')), 'nothing saved');
  await shot('shared-exercise');
  await press('92-later', 'Chat about');
  await until('a chat in the shared exercise', () => events().filter((x) => x.event === 'start').at(-1)?.cwd.endsWith('92-later'));
});
await check('an attempt saved by another program shows up by itself', async () => {
  writeFileSync(path.join(sharedHome, 'corner-bakery/20260103/teaching-exercises/shared-topic/92-later/.grade/attempts.jsonl'), '{"ts":"2026-01-03T00:00:00Z","eid":"x1","event":"graded","verdict":"retry","message":"Close"}\n');
  await rowSays('92-later', 'almost there');
});
await check('choosing another folder lists what is there, and the default brings the first back', async () => {
  sharedOne(otherHome, '20260104', '93-other-folder', workspace);
  await clear();
  await chooseFolder(otherHome);
  // The scratch folder is under /tmp, so the choice comes with a warning.
  const warning = e.page.locator('.monaco-dialog-box', { hasText: 'inside a folder named tmp' });
  await warning.waitFor();
  expect(savedHome() === undefined, 'saved before the warning was answered');
  await warning.getByRole('button', { name: 'Use it' }).click();
  await until('the setting is saved', () => savedHome() === otherHome);
  await rowSays('93-other-folder', 'not started', 30_000);
  await gone('90-shared');
  await shot('other-folder');
  await clear();
  await choose('Use the default folder');
  await warning.getByRole('button', { name: 'Use it' }).click(); // the default is under the scratch folder too
  await rowSays('90-shared', 'passed', 30_000);
  await gone('93-other-folder');
});
await check('a folder that cannot be used says why and is not saved', async () => {
  const before = savedHome();
  await clear();
  await chooseFolder('/proc');
  await toast('The exercise folder was not changed: cannot write to /proc').waitFor();
  expect(savedHome() === before, `saved ${savedHome()}`);
  await clear();
});
await check('the setting changed by another program is followed', async () => {
  writeFileSync(homeSettings, JSON.stringify({ 'exercises.home': otherHome }));
  await rowSays('93-other-folder', 'not started', 30_000);
});
await e.close();

e = await start('--new-window');
await check('a first exercise with no folder open starts in the shared folder', async () => {
  await e.page.waitForTimeout(3000);
  await e.command('teach-ide: Make a first exercise');
  const box = e.page.locator('.quick-input-widget', { hasText: 'What do you want to learn?' });
  await box.waitFor();
  await box.locator('input.input').fill('sorting');
  await e.page.keyboard.press('Enter');
  await until('a chat in the shared folder', () => events().filter((x) => x.event === 'start').at(-1)?.cwd === otherHome);
});
await e.close();
try { execFileSync('tmux', ['-L', socket, 'kill-server'], { stdio: 'ignore' }); } catch { /* none left */ }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
