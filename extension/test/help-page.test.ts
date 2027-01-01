import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { COMMANDS, helpPage, isHelpCommand } from '../src/help-page.ts';

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const html = helpPage({ script: 'help.js', style: 'help.css', source: 'here:', nonce: 'abc' });

test('the page may run only the commands on its list', () => {
  for (const id of Object.keys(COMMANDS)) assert.ok(isHelpCommand(id));
  for (const id of ['workbench.action.quit', 'teachIde.installPlugin', 'toString', '__proto__', 1, undefined, ['teachIde.check']]) assert.ok(!isHelpCommand(id), String(id));
});
test('the commands and the button names on the page exist in the extension', () => {
  const commands: { command: string; title: string }[] = manifest.contributes.commands;
  for (const id of Object.keys(COMMANDS)) assert.ok(commands.some((c) => c.command === id), id);
  const names = [...html.split('class="buttons"')[1].matchAll(/<b>(.*?)<\/b>/g)].map((m) => m[1]);
  assert.equal(names.length, 7);
  for (const name of names) assert.ok(commands.some((c) => c.title === name), name);
});
test('the page says where the task is, with and without a README', () => {
  const again = /<li><b>Read the task again\.<\/b>(.*?)<\/li>/.exec(html)![1];
  assert.match(again, /comment at the top of the exercise file/);
  assert.match(again, /README/);
  assert.match(html, /Without a README, it opens the exercise file at the top/);
});
test('the page allows no inline code or styles', () => assert.ok(!/unsafe-inline|style="|onclick/.test(html)));
