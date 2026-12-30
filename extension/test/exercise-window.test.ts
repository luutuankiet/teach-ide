import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backLabel, readArrival } from '../src/arrival.ts';
import { busyIn } from '../src/processes.ts';

test('a note is for the window it names, once, and only for a short time', () => {
  const now = 1_000_000_000;
  const note = { folder: 'file:///a', at: now - 5000 };
  assert.deepEqual(readArrival(note, 'file:///a', now), { mine: true, over: true });
  assert.deepEqual(readArrival(note, 'file:///b', now), { mine: false, over: false }, 'another window leaves it alone');
  assert.deepEqual(readArrival(note, undefined, now), { mine: false, over: false });
  assert.deepEqual(readArrival({ ...note, at: now - 3_600_000 }, 'file:///a', now), { mine: false, over: true }, 'too old');
  assert.deepEqual(readArrival({ ...note, at: now + 60_000 }, 'file:///a', now), { mine: false, over: true }, 'from the future');
  assert.deepEqual(readArrival(undefined, 'file:///a', now), { mine: false, over: false });
});

test('the way back is named after the project', () => {
  const label = (uri: string | null) => backLabel({ uri, folders: [] });
  assert.equal(label('file:///home/me/corner%20bakery'), 'Back to corner bakery');
  assert.equal(label('vscode-remote://ssh-remote%2Bhost/work/shop/'), 'Back to shop');
  assert.equal(label('file:///work/two.code-workspace'), 'Back to two');
  assert.equal(label(null), 'Close this exercise', 'there was no project');
});

test('a waiting shell is not busy; one with a program in it, or a program on its own, is', () => {
  const table = '  10     1 bash\n  11     1 -zsh\n  12    11 vim\n  13     1 /usr/bin/node\n  14     1 /bin/zsh\n';
  assert.deepEqual(busyIn(table, [10, 11, 13, 14, 99]), [11, 13]);
});
