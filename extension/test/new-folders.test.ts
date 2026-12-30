import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { NewFolders } from '../src/new-folders.ts';

const pause = () => new Promise((done) => setTimeout(done, 200));

test('folders made at once are followed, also after they were removed and made again', async () => {
  const home = mkdtempSync(path.join(os.tmpdir(), 'new-folders-'));
  const seen = new Set<string>();
  const folders = new NewFolders((file) => seen.add(path.relative(home, file)));
  const grade = path.join(home, 'project/20260102/teaching-exercises/topic/01-one/.grade');
  try {
    for (let round = 0; round < 2; round++) {
      mkdirSync(grade, { recursive: true });
      folders.follow(path.join(home, 'project'));
      await pause();
      seen.clear();
      writeFileSync(path.join(grade, 'attempts.jsonl'), '{}\n');
      await pause();
      assert.ok(seen.has('project/20260102/teaching-exercises/topic/01-one/.grade/attempts.jsonl'), `round ${round}`);

      seen.clear();
      mkdirSync(path.join(grade, '../../02-two/.grade'), { recursive: true });
      await pause();
      assert.ok(seen.has('project/20260102/teaching-exercises/topic/02-two/.grade'), `round ${round}`);
      rmSync(path.join(home, 'project'), { recursive: true });
      await pause();
    }
    mkdirSync(path.join(home, 'node_modules/deep'), { recursive: true });
    seen.clear();
    folders.follow(path.join(home, 'node_modules'));
    assert.equal(seen.size, 0);
  } finally {
    folders.dispose();
    rmSync(home, { recursive: true, force: true });
  }
});
