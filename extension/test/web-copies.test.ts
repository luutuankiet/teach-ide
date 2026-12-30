// Are all files copied from gh-md-editor as they were recorded?
import assert from 'node:assert/strict';
import { cpSync, appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { FOLDER, problems } from '../web-copies.mjs';

test('no copy was edited without being recorded', () => {
  assert.deepEqual(problems(), [], 'run: node web-copies.mjs record <path> "<reason>"');
});

test('an edited copy and an unknown file are both reported', () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'web-copies-'));
  try {
    cpSync(FOLDER, folder, { recursive: true });
    appendFileSync(path.join(folder, 'src/lib/map-marks.ts'), '\n// changed');
    writeFileSync(path.join(folder, 'src/lib/new.ts'), '');
    assert.deepEqual(problems(folder).sort(), ['src/lib/map-marks.ts: edited after it was recorded', 'src/lib/new.ts: not recorded']);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
