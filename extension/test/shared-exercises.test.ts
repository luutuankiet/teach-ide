import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { listExercises } from '../src/shared-exercises.ts';

/** A home folder of its own, with a project and the shared folder in it. */
function place() {
  const homeDir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'teach-ide-shared-')));
  delete process.env.GH_MD_EDITOR_HOME;
  Object.assign(process.env, { HOME: homeDir, XDG_CONFIG_HOME: path.join(homeDir, '.config') });
  const write = (file: string, text: string) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };
  const project = path.join(homeDir, 'dev/shop');
  mkdirSync(project, { recursive: true });
  const exercise = (name: string, root?: string, within = '', home = path.join(homeDir, 'dev/exercises')) => {
    const dir = path.join(home, 'any/20260101/teaching-exercises/topic', name);
    write(path.join(dir, 'ex.py'), '');
    if (root) write(path.join(dir, '.grade/root.json'), JSON.stringify({ version: 1, root, within }));
    return dir;
  };
  const settings = (value: object) => write(path.join(homeDir, '.config/gh-md-editor/settings.json'), JSON.stringify(value));
  return { homeDir, project, write, exercise, settings };
}
const names = async (...folders: string[]) => (await listExercises(folders, true)).map((e) => e.name).sort();

test('a project lists its own exercises and the shared ones made for it or below it', async () => {
  const { homeDir, project, write, exercise } = place();
  write(path.join(project, 'tmp/20260101/teaching-exercises/topic/in-project/ex.py'), '');
  exercise('for-project', project);
  exercise('for-part', project, 'api');
  exercise('for-neighbour', `${project}-two`);
  exercise('for-nobody');
  assert.deepEqual(await names(project), ['for-part', 'for-project', 'in-project']);
  symlinkSync(project, path.join(homeDir, 'link'));
  assert.deepEqual(await names(path.join(homeDir, 'link')), ['for-part', 'for-project', 'in-project']);
});

test('an open exercise lists what its project lists', async () => {
  const { homeDir, project, write, exercise } = place();
  const [one, orphan] = [exercise('one', project), exercise('orphan')];
  exercise('two', project);
  exercise('for-neighbour', `${project}-two`);
  const inProject = path.join(project, 'tmp/20260101/teaching-exercises/topic/in-project');
  write(path.join(inProject, 'ex.py'), '');
  const all = ['for-neighbour', 'one', 'orphan', 'two'];
  assert.deepEqual(await names(one), ['in-project', 'one', 'two']);
  assert.deepEqual(await names(inProject), ['in-project', 'one', 'two']);
  assert.deepEqual(await names(orphan), all, 'made for no project');
  const from = async (folder: string, cameFrom: string[]) => (await listExercises([folder], true, cameFrom)).map((e) => e.name);
  assert.deepEqual(await from(one, [project]), (await listExercises([project])).map((e) => e.name), 'same order too');
  assert.deepEqual((await from(one, [])).sort(), all, 'came from a window with no folder');
  assert.deepEqual((await from(one, [orphan])).sort(), all);
  assert.deepEqual((await from(one, [`${project}-two`])).sort(), ['for-neighbour', 'one'], 'the open one is always listed');
  assert.deepEqual(await names(path.join(homeDir, 'dev/shop')), ['in-project', 'one', 'two']);
});

test('no open folder, the shared folder, a topic inside it or a folder around it lists all shared exercises once', async () => {
  const { homeDir, project, exercise } = place();
  const one = exercise('one', project);
  exercise('two');
  for (const folders of [[], [path.join(homeDir, 'dev/exercises')], [path.dirname(one)], [path.join(homeDir, 'dev')], [one, homeDir]]) assert.deepEqual(await names(...folders), ['one', 'two'], folders.join());
});

test('a linked worktree lists what was made for the main checkout', async () => {
  const { homeDir, project, exercise } = place();
  const git = (...args: string[]) => execFileSync('git', ['-C', project, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { stdio: 'pipe' });
  git('init', '-q');
  git('commit', '-q', '--allow-empty', '-m', 'start');
  const worktree = path.join(homeDir, 'elsewhere');
  git('worktree', 'add', '-q', worktree);
  exercise('for-project', project);
  assert.deepEqual(await names(worktree), ['for-project']);
});

test('ignored folders are left out, and the setting moves the shared folder', async () => {
  const { homeDir, project, exercise, settings } = place();
  const hidden = exercise('hidden', project);
  exercise('shown', project);
  settings({ 'exercises.ignoredFolders': [hidden] });
  assert.deepEqual(await names(project), ['shown']);
  exercise('moved', project, '', path.join(homeDir, 'practice'));
  settings({ 'exercises.home': '~/practice' });
  assert.deepEqual(await names(project), ['moved']);
});

test('a new shared exercise is found without a fresh search', async () => {
  const { project, exercise } = place();
  exercise('first', project);
  await names(project);
  exercise('second', project);
  assert.equal((await listExercises([project])).length, 2);
});
