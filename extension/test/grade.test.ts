import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { parseVerdict } from '../src/claude-args.ts';
import { grade, graderPrompt } from '../src/grade.ts';

async function exerciseWith(script: string): Promise<{ claude: string; dir: string; model: string; defaultPrompt: string }> {
  const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'teach-ide-test-')));
  const claude = path.join(dir, 'claude');
  await fs.writeFile(claude, `#!/bin/bash\n${script}\n`, { mode: 0o755 });
  return { claude, dir, model: 'test', defaultPrompt: 'grade this' };
}
const resultLine = (text: string) => JSON.stringify({ type: 'result', session_id: 'session-1', result: text });

test('the last line with a verdict counts', () => {
  assert.deepEqual(parseVerdict('{"verdict":"retry","message":"a"}\n```\n{"verdict":"pass","message":"b"}\n```'), { verdict: 'pass', message: 'b' });
  assert.equal(parseVerdict('{"verdict":"maybe"} {broken}'), null);
  assert.equal(parseVerdict(''), null);
});

test('a check gives the verdict, the session and progress', async () => {
  const tool = JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: 'python3 ex.py' } }] } });
  const options = await exerciseWith(`echo '${tool}'\nprintf '%s' '${resultLine('ok\n{"verdict":"pass","message":"Well done"}')}'`);
  const seen: string[] = [];
  assert.deepEqual(await grade({ ...options, onProgress: (text) => seen.push(text) }), { verdict: 'pass', message: 'Well done', sessionId: 'session-1' });
  assert.deepEqual(seen, ['running python3 ex.py']);
});

test("the exercise's own prompt wins over the bundled one", async () => {
  const { dir } = await exerciseWith('');
  assert.equal(await graderPrompt(dir, 'bundled'), 'bundled');
  await fs.mkdir(path.join(dir, '.grade'));
  await fs.writeFile(path.join(dir, '.grade/prompt.md'), 'own');
  assert.equal(await graderPrompt(dir, 'bundled'), 'own');
});

test('unreadable output and a missing program are told apart', async () => {
  const unreadable = await grade(await exerciseWith(`echo '${resultLine('hello')}'; exit 1`));
  assert.ok(unreadable.verdict === null && unreadable.reason === 'unreadable' && unreadable.detail.includes('hello'));
  const missing = await grade({ ...await exerciseWith(''), claude: '/nowhere/claude' });
  assert.ok(missing.verdict === null && missing.reason === 'not-started');
});

test('cancelling ends the programs the grader started too', async () => {
  const options = await exerciseWith('sleep 60 & echo $! > child.pid; wait');
  const stop = new AbortController();
  const running = grade({ ...options, signal: stop.signal });
  const pidFile = path.join(options.dir, 'child.pid');
  while (!(await fs.readFile(pidFile, 'utf8').catch(() => ''))) await new Promise((r) => setTimeout(r, 20));
  stop.abort();
  const result = await running;
  assert.ok(result.verdict === null && result.reason === 'cancelled');
  await new Promise((r) => setTimeout(r, 200));
  const state = await fs.readFile(`/proc/${(await fs.readFile(pidFile, 'utf8')).trim()}/stat`, 'utf8').catch(() => 'gone');
  assert.ok(state === 'gone' || / Z /.test(state));
});
