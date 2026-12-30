// With the older context-lab pair programming also installed, does exactly one of the two answer?
//   node --test plugin/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execSync, spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'pair-programming.mjs');
const base = realpathSync(mkdtempSync(join(tmpdir(), 'two-plugins-')));
const config = join(base, 'config');
const repo = join(base, 'repo');
const other = join(base, 'other');
const otherSessions = join(config, 'pair-programming', 'sessions');

for (const dir of [repo, otherSessions, join(config, 'plugins'), join(other, 'claude', 'hooks')]) mkdirSync(dir, { recursive: true });
writeFileSync(join(repo, 'notes.txt'), 'one\n');
writeFileSync(join(other, 'claude', 'hooks', 'pair-programming.mjs'), '');
execSync('git init -q && git -c user.email=t@t -c user.name=t commit -q --allow-empty -m init', { cwd: repo });
test.after(() => rmSync(base, { recursive: true, force: true }));

function installOther(enabled) {
  writeFileSync(join(config, 'plugins', 'installed_plugins.json'), JSON.stringify({ plugins: { 'older@somewhere': [{ installPath: other }] } }));
  writeFileSync(join(config, 'settings.json'), JSON.stringify({ enabledPlugins: { 'older@somewhere': enabled } }));
}

function prompt(sid, text) {
  const env = { ...process.env, HOME: base, CLAUDE_CONFIG_DIR: config };
  for (const name of ['TEACH_IDE_PAIR', 'TEACH_IDE_EXERCISE_DIR']) delete env[name];
  const input = JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: sid, cwd: repo, prompt: text });
  const run = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', env });
  assert.equal(run.status, 0);
  return run.stdout ? JSON.parse(run.stdout).hookSpecificOutput.additionalContext : '';
}

test('installed but disabled: this one answers', () => {
  installOther(false);
  assert.match(prompt('a', '/pair-programming on'), /pair-programming is on for/);
});

test('enabled: the typed command is left to the other, and this one stops', () => {
  installOther(true);
  assert.equal(prompt('a', '/pair-programming on'), '');
  appendFileSync(join(repo, 'notes.txt'), 'two\n');
  assert.equal(prompt('a', 'look'), '');
});

test('on in both: only the other reports', () => {
  installOther(false);
  prompt('b', '/pair-programming on');
  writeFileSync(join(otherSessions, 'b.json'), JSON.stringify({ root: repo }));
  appendFileSync(join(repo, 'notes.txt'), 'three\n');
  assert.equal(prompt('b', 'look'), '');
  writeFileSync(join(otherSessions, 'b.json'), JSON.stringify({ off: true }));
  assert.match(prompt('b', 'look'), /\+three/);
});
