// Does run.sh start the right hook with the right node, and otherwise say nothing?
//   node --test plugin/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'hooks');
const base = realpathSync(mkdtempSync(join(tmpdir(), 'run-sh-')));
const withNode = join(base, 'with node');
const without = join(base, 'without');
const code = join(base, 'VS Code', 'code');
const LINKS = { TEACH_IDE_CHAT: '1', TEACH_IDE_LINK_BASE: 'x://y' };
test.after(() => rmSync(base, { recursive: true, force: true }));

// A copy of run.sh next to nothing: the fake runtimes only say how they were started.
const fakeNode = (name) => `#!/bin/sh\necho "${name} \${1##*/} electron=\${ELECTRON_RUN_AS_NODE:-unset}"\n`;
for (const folder of [withNode, without, dirname(code)]) mkdirSync(folder);
copyFileSync(join(HOOKS, 'run.sh'), join(base, 'run.sh'));
for (const [path, name] of [[join(withNode, 'node'), 'path-node'], [code, 'vscode']]) {
  writeFileSync(path, fakeNode(name));
  chmodSync(path, 0o755);
}

const TOOLS = `${withNode}:/usr/bin:/bin`; // the tool check also needs cat

function run(which, env = {}, folder = withNode, input = '{}') {
  const result = spawnSync('/bin/sh', [join(base, 'run.sh'), which], { input, encoding: 'utf8', env: { PATH: folder, ...env } });
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  return result.stdout.trim();
}

test('links start only in a chat the extension opened', () => {
  assert.equal(run('links', LINKS), 'path-node links.mjs electron=unset');
  for (const name of Object.keys(LINKS)) assert.equal(run('links', { ...LINKS, [name]: '' }), '', `without ${name}`);
});

test('the exercise hook starts for an exercise or a note', () => {
  assert.equal(run('exercise'), '');
  for (const name of ['TEACH_IDE_EXERCISE_DIR', 'TEACH_IDE_CHAT_NOTE']) {
    assert.equal(run('exercise', { [name]: 'x' }), 'path-node exercise-context.mjs electron=unset');
  }
});

test('pair programming never starts in a grading chat, and an unknown name does nothing', () => {
  assert.equal(run('pair'), 'path-node pair-programming.mjs electron=unset');
  assert.equal(run('pair', { TEACH_IDE_GRADER: '1' }), '');
  assert.equal(run('nonsense'), '');
});

test('around a tool call, node starts only when pair programming has something to do', () => {
  const config = join(base, 'my config');
  const sessions = join(config, 'teach-ide', 'pair-programming', 'sessions');
  const NODE = 'path-node pair-programming.mjs electron=unset';
  const call = (event, env = {}) => run('tool', { CLAUDE_CONFIG_DIR: config, ...env }, TOOLS, JSON.stringify(event));
  const mine = { session_id: 'aaa-1', tool_name: 'Edit' };
  const subagent = { ...mine, agent_id: 'x' };

  assert.equal(call(mine), '', 'never used on this machine');
  assert.equal(call({ ...mine, tool_input: { command: ': teach-ide pair-programming on' } }), NODE, 'a shell line can turn it on');
  assert.equal(call({ ...mine, tool_input: { content: 'x'.repeat(70000) } }), NODE, 'too big to search');

  mkdirSync(sessions, { recursive: true });
  writeFileSync(join(sessions, 'bbb-2.json'), '{"root":"/r"}');
  assert.equal(call(mine), '', 'on in another session only');
  assert.equal(call(subagent), NODE, "a subagent's edit is labelled for the other session");

  writeFileSync(join(sessions, 'aaa-1.json'), '{"root":"/r"}');
  assert.equal(call(mine), NODE, 'on here');
  assert.equal(call(mine, { TEACH_IDE_GRADER: '1' }), '', 'never in a grading chat');

  for (const name of ['aaa-1', 'bbb-2']) writeFileSync(join(sessions, `${name}.json`), '{"off":true,"since":1}');
  assert.equal(call(mine), '', 'turned off here');
  assert.equal(call(subagent), '', 'off everywhere');
});

test('the tool check hands the event to node unchanged', () => {
  const event = JSON.stringify({ tool_input: { command: ': pair-programming \\n %s \\\\ "é" $HOME' } });
  const cat = join(base, 'cat node');
  mkdirSync(cat);
  writeFileSync(join(cat, 'node'), '#!/bin/sh\nexec /bin/cat\n');
  chmodSync(join(cat, 'node'), 0o755);
  assert.equal(run('tool', {}, `${cat}:/usr/bin:/bin`, event), event);
});

test("without node, VS Code's own runtime is used, told to act as node", () => {
  assert.equal(run('links', { ...LINKS, TEACH_IDE_NODE: code }, without), 'vscode links.mjs electron=1');
  assert.equal(run('links', { ...LINKS, TEACH_IDE_NODE: code }), 'path-node links.mjs electron=unset', 'node on PATH wins');
});

test('without any node: silence and success', () => {
  assert.equal(run('links', LINKS, without), '');
  assert.equal(run('links', { ...LINKS, TEACH_IDE_NODE: join(base, 'gone') }, without), '');
});

test('every hook that hooks.json starts exists', () => {
  const commands = [...readFileSync(join(HOOKS, 'hooks.json'), 'utf8').matchAll(/run\.sh\\" (\w+)"/g)];
  assert.ok(commands.length >= 6);
  const names = new Set(commands.map((match) => match[1]));
  const starter = readFileSync(join(HOOKS, 'run.sh'), 'utf8');
  for (const name of names) {
    const script = new RegExp(`^\\s*${name}\\).*script=(\\S+)`, 'm').exec(starter)?.[1];
    assert.ok(script && existsSync(join(HOOKS, script)), name);
  }
});
