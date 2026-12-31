// Do the changes on the Focus page reach the file, and is nothing of others lost? Saved by the real writer. `npm run build` first.
//   node --experimental-strip-types --no-warnings test/home-focus.e2e.ts <folder for the files that were saved>
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { renameSession, setNotes } from '../src/home/focus-writer.ts';
import { readMessage } from '../src/home/messages.ts';
import { homePage } from '../src/home/page.ts';
import { bundled } from './bundled.ts';
import { learnerFolder } from './learner-folder.ts';
import { openPage } from './webview-harness.ts';
// @ts-ignore: plain JS shared with the plugin
import { homeData } from '../../plugin/skills/teach-ide/scripts/home-data.mjs';

const { saveFocus } = await bundled('src/home/saves.ts');
const kept = process.argv[2];
const AT = '2026-11-02T12:00:00.000Z';
const [COUNT, STOP, NESTED, SPLIT, GONE] = ['ex:loops/01-count-up', 'ex:loops/02-early-stop', 'ex:loops/03-nested', 'ex:strings/01-split', 'ex:away/01-gone'];
const session = (id: string, more = {}) => ({ id, title: 'Loops first', source: { kind: 'custom', id: null }, items: [COUNT, STOP, NESTED, GONE], createdAt: AT, updatedAt: AT, endedAt: null, notes: 'Start small', notesAt: AT, ...more });
const file = (sessions: object, active: string | null = 's1') => ({ version: 1, sessions, active });

async function run(name: string, start: object | null, test: (home: Awaited<ReturnType<typeof open>>) => Promise<void>) {
  const learner = learnerFolder();
  try {
    const home = await open(learner.project, start);
    await test(home);
    assert.deepEqual(home.problems, []);
    for (const message of home.sent) assert.ok(readMessage(message), JSON.stringify(message));
    await home.close();
    if (kept && start) copyFileSync(home.at, path.join(kept, `focus-${name.replaceAll(' ', '-')}.json`));
  } finally { learner.end(); }
  console.log(`ok: ${name}`);
}
async function open(project: string, start: object | null) {
  const at = path.join(process.env.GH_MD_EDITOR_HOME!, 'config/map/focus.json');
  mkdirSync(path.dirname(at), { recursive: true });
  if (start) writeFileSync(at, JSON.stringify(start));
  const how = { isSilent: false };
  const home = await openPage({ html: homePage, name: 'home', answer: (message) => { if (message.type === 'save' && !how.isSilent) void save(message.save.focus); } });
  const show = () => home.send({ type: 'data', data: homeData([project]) });
  async function save(change: any) {
    const answer = { type: 'saved', ask: change.ask, session: null as unknown, problem: null as string | null };
    try { answer.session = await saveFocus(change); } catch (error) { answer.problem = (error as Error).message; }
    await show();
    await home.send(answer);
  }
  await show();
  await home.page.getByRole('button', { name: 'Focus', exact: true }).click();
  const { page } = home;
  return { ...home, at, how, show, read: () => JSON.parse(readFileSync(at, 'utf8')),
    /** First a moment for the page to say "Saving...", then until it says it no more. The search field has a status line too, so look at all. */
    idle: async () => { await page.waitForTimeout(60); await page.waitForFunction(() => [...document.querySelectorAll('.status')].every((e) => e.textContent !== 'Saving...')); },
    button: (name: string | RegExp) => page.getByRole('button', { name }), notes: page.getByLabel('Notes'), title: page.getByLabel('Name of the session'),
    alert: page.getByRole('alert'), focused: () => page.evaluate(() => { const el = document.activeElement as HTMLElement; return `${el.closest('li')?.dataset.item} ${el.dataset.do}`; }) };
}

await run('two quick changes both land and the keyboard stays on the moved item', file({ s1: session('s1') }), async (home) => {
  await home.button('Move down: ').first().focus();
  await home.page.evaluate(() => { for (let n = 0; n < 2; n++) document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true, cancelable: true })); });
  await home.idle();
  assert.deepEqual(home.read().sessions.s1.items, [STOP, NESTED, COUNT, GONE]);
  assert.equal(await home.focused(), `${COUNT} down`);
  await home.page.keyboard.press('Alt+ArrowUp');
  await home.idle();
  assert.deepEqual(home.read().sessions.s1.items, [STOP, COUNT, NESTED, GONE]);
  assert.equal(await home.focused(), `${COUNT} down`);
});

await run('an outside change is not written over and the typed text is kept', file({ s1: session('s1') }), async (home) => {
  await home.notes.fill('My own words');
  await setNotes(home.read().sessions.s1, 'From the web IDE');
  await home.show();
  assert.equal(await home.notes.inputValue(), 'My own words');
  await home.notes.blur();
  await home.alert.waitFor();
  assert.match(await home.alert.innerText(), /notes.*changed somewhere else/);
  assert.equal(await home.notes.inputValue(), 'My own words');
  assert.equal(await home.page.locator('blockquote').innerText(), 'From the web IDE');
  assert.equal(home.read().sessions.s1.notes, 'From the web IDE');
  await home.button('Save my text instead').click();
  await home.idle();
  assert.equal(home.read().sessions.s1.notes, 'My own words');

  await home.title.fill('My title');
  await renameSession(home.read().sessions.s1, 'Their title');
  await home.show();
  await home.title.press('Enter');
  await home.page.locator('blockquote').waitFor();
  assert.deepEqual([await home.title.inputValue(), await home.page.locator('blockquote').innerText(), home.read().sessions.s1.title], ['My title', 'Their title', 'Their title']);
  await home.button('Use the text from the file').click();
  assert.equal(await home.title.inputValue(), 'Their title');
});

const strange = { id: 'bad', title: 7, colour: 'red' };
await run('unknown fields and bad sessions and missing items stay', { ...file({ s1: session('s1', { mood: 'calm' }), bad: strange }), later: { a: 1 } }, async (home) => {
  await home.page.getByText('1 session cannot be read').waitFor();
  await home.page.locator(`li[data-item="${GONE}"]`).getByText('not on this computer').waitFor();
  await home.page.getByLabel('Add an exercise').fill('split');
  await home.button(/^Add: /).click();
  await home.idle();
  await home.button(/^Remove from the session: /).first().click();
  await home.idle();
  const { sessions, later } = home.read();
  assert.deepEqual([sessions.s1.items, sessions.s1.mood, sessions.bad, later], [[STOP, NESTED, GONE, SPLIT], 'calm', strange, { a: 1 }]);
});

await run('a refusal while sync lists entries says why and gives back what was chosen', null, async (home) => {
  writeFileSync(path.join(path.dirname(home.at), 'sync.json'), JSON.stringify({ docs: { focus: { entries: { s9: {} } } } }));
  const name = home.page.getByLabel('Name of a new session');
  await name.fill('Evening');
  await home.button('New session').click();
  await home.alert.waitFor();
  assert.match(await home.alert.innerText(), /still has to put it back from its sync/);
  assert.equal(await name.inputValue(), 'Evening');
  await home.button('Exercises').click();
  await home.page.getByRole('checkbox').first().check();
  await home.button('Start a new session').click();
  await home.page.getByRole('alert').filter({ hasText: 'sync' }).waitFor();
  await home.page.getByText('1 exercise picked').waitFor();
  assert.throws(home.read, /ENOENT/);
});

await run('delete asks first and knows our own new notes from those of others', file({ s1: session('s1'), s2: session('s2', { title: 'Later' }) }), async (home) => {
  await home.notes.first().fill('Typed just before');
  await home.button('Delete...').first().click();
  await home.idle();
  assert.equal(home.read().sessions.s1.notes, 'Typed just before');
  await setNotes(home.read().sessions.s1, 'From outside');
  await home.show();
  await home.button('Delete').and(home.page.getByText('Delete', { exact: true })).click();
  await home.alert.waitFor();
  assert.ok(home.read().sessions.s1);
  await home.button('Delete...').first().click();
  assert.equal(await home.page.evaluate(() => document.activeElement?.textContent), 'Keep it');
  await home.button('Keep it').click();
  await home.notes.first().fill('Our last words');
  await home.button('Delete...').first().click();
  await home.idle();
  await home.button('Delete').and(home.page.getByText('Delete', { exact: true })).click();
  await home.page.getByText('The session was deleted.').waitFor();
  const { sessions, active } = home.read();
  assert.deepEqual([Object.keys(sessions), active], [['s2'], null]);
});

await run('make active and finish and reopen, and picks go to the active session', file({ s1: session('s1'), s2: session('s2', { title: 'Later', items: [] }) }), async (home) => {
  await home.page.getByText('Later').click();
  await home.button('Make active').click();
  await home.page.getByText('"Later" is active now.').waitFor();
  await home.button('Exercises').click();
  await home.page.getByRole('checkbox').first().check();
  await home.button('Add to "Later"').click();
  await home.page.getByText('1 exercise added to "Later".').waitFor();
  assert.equal(home.read().sessions.s2.items.length, 1);
  await home.button('Focus').and(home.page.getByText('Focus', { exact: true })).click();
  await home.button('Finish').first().click();
  await home.page.getByText('The session is finished.').waitFor();
  assert.ok(home.read().sessions.s2.endedAt);
  await home.page.getByText('Finished (1)').click();
  await home.page.locator('[data-session=s2] summary').click();
  await home.button('Reopen').click();
  await home.page.getByText('open again, and active').waitFor();
  assert.deepEqual([home.read().active, home.read().sessions.s2.endedAt], ['s2', null]);
});

await run('several picks go together and each can be taken back', file({ s1: session('s1', { items: [] }) }), async (home) => {
  await home.button('Exercises').click();
  const boxes = home.page.getByRole('checkbox');
  for (const n of [0, 1, 2]) await boxes.nth(n).check();
  await home.page.getByText('3 exercises picked').waitFor();
  await boxes.nth(1).uncheck();
  assert.deepEqual([await boxes.nth(0).isChecked(), await boxes.nth(1).isChecked(), await boxes.nth(2).isChecked()], [true, false, true]);
  await home.button('Add to "Loops first"').click();
  await home.page.getByText('2 exercises added to "Loops first".').waitFor();
  assert.equal(home.read().sessions.s1.items.length, 2);
  assert.equal(await boxes.nth(0).isChecked(), false);
});

await run('the bar under the list can stop waiting and gives the picks back', file({ s1: session('s1', { items: [] }) }), async (home) => {
  await home.button('Exercises').click();
  await home.page.getByRole('checkbox').first().check();
  await home.page.clock.install();
  home.how.isSilent = true;
  await home.button('Add to "Loops first"').click();
  await home.page.clock.runFor(19_000);
  assert.equal(await home.button('Stop waiting').count(), 0);
  await home.page.clock.runFor(2_000);
  home.how.isSilent = false;
  await home.button('Stop waiting').click();
  assert.match(await home.alert.innerText(), /may be saved or not/);
  // The page also sends "view" by itself, 300 ms after any change, to remember what is on screen.
  assert.equal(home.sent.findLast((m) => m.type !== 'view')?.type, 'refresh');
  await home.page.getByText('1 exercise picked').waitFor();
  await home.button('Add to "Loops first"').click();
  await home.page.getByText('1 exercise added to "Loops first".').waitFor();
  assert.equal(home.read().sessions.s1.items.length, 1);
});

await run('an answer that never comes does not stop the page', file({ s1: session('s1') }), async (home) => {
  await home.page.clock.install();
  home.how.isSilent = true;
  await home.button('Put aside').click();
  await home.page.clock.runFor(21_000);
  home.how.isSilent = false;
  await home.button('Stop waiting').click();
  assert.match(await home.alert.innerText(), /may be saved or not/);
  assert.equal(home.sent.findLast((m) => m.type !== 'view')?.type, 'refresh');
  await home.button('Finish').click();
  await home.page.getByText('The session is finished.').waitFor();
});
