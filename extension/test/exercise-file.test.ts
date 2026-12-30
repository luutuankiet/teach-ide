import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buttonState, exerciseOf } from '../src/exercise-file.ts';
import { summarise, type Exercise } from '../src/exercises.ts';

const exercise = (dir: string) => ({ dir }) as Exercise;
const row = (verdict: string, ts: string) => JSON.stringify({ ts, event: 'graded', verdict });

test('a file belongs to the exercise folder around it, at any depth', () => {
  const all = [exercise('/w/t/01-a'), exercise('/w/t/01-a-more')];
  assert.equal(exerciseOf('/w/t/01-a-more/ex.py', all), all[1]);
  assert.equal(exerciseOf('/w/t/01-a/pkg/deep/mod.py', all), all[0]);
  assert.equal(exerciseOf('/w/t/notes.md', all), undefined);
  assert.equal(exerciseOf('/w/t/01-a', all), undefined);
});

test('the button follows the last check, also after an earlier pass', () => {
  const say = (log: string, checking = false) => buttonState(summarise(log), checking);
  const [pass, miss] = [row('pass', '2026-01-01T00:00:00Z'), row('retry', '2026-01-02T00:00:00Z')];
  assert.equal(say(''), 'ready');
  assert.equal(say(pass), 'ready');
  assert.equal(say(miss), 'again');
  assert.equal(say(`${pass}\n${miss}`), 'again');
  assert.equal(say(miss, true), 'checking');
});
