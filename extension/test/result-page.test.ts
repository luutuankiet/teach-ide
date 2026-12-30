import assert from 'node:assert/strict';
import test from 'node:test';
import { resultPage } from '../src/result-page.ts';

const files = { script: 'result.js', style: 'result.css', source: 'here:', nonce: 'abc' };
test('the message of the grader is text, never HTML', () => {
  const html = resultPage({ passed: false, exercise: '<i>one</i>', message: '<img src=x onerror="go()"> & more', tries: 2, actions: ['Chat about it'] }, files);
  assert.ok(!/<img|<i>/.test(html));
  assert.ok(html.includes('2 checks so far') && html.includes('Almost there') && html.includes('data-action="Chat about it"'));
  assert.ok(!/wrong|unsafe-inline/i.test(html));
});
