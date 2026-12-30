// The extension is bundled as cjs, where import.meta.url is empty. A learner with no files of their
// own must still get the starter skill map there.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { build } from 'esbuild';

const SCRIPTS = path.resolve(import.meta.dirname, '../../plugin/skills/teach-ide/scripts');
const STARTER = path.join(SCRIPTS, 'skill-map.json');
let folder: string;
before(() => { folder = mkdtempSync(path.join(tmpdir(), 'skill-map-bundle-')); });
after(() => rmSync(folder, { recursive: true, force: true }));

/** What `code` prints when it is bundled as the extension is and run with an empty config folder. */
async function runBundled(code: string) {
  const outfile = path.join(folder, 'bundle.cjs');
  await build({
    stdin: { contents: `import { skillMap, skillCounts } from './learner-core.mjs';\n${code}`, resolveDir: SCRIPTS },
    bundle: true, minify: true, platform: 'node', format: 'cjs', target: 'node20', outfile, logLevel: 'silent',
  });
  const run = spawnSync(process.execPath, [outfile, STARTER], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: folder } });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

test('the bundled extension gets the starter skill map from the file it names', async () => {
  const map = await runBundled('console.log(JSON.stringify(skillMap(process.argv[2])))');
  assert.equal(map.id, 'skills');
  assert.ok(map.nodes.length > 10);
  assert.deepEqual([...new Set(map.nodes.map((n: { kind: string }) => n.kind))], ['milestone', 'topic', 'skill']);
});

test('the bundled extension counts skills from the same file', async () => {
  const counts = await runBundled('console.log(JSON.stringify(skillCounts([], process.argv[2])))');
  assert.ok(counts.length > 10);
  assert.ok(counts.every((s: { state: string }) => s.state === 'new'));
});

test('the bundled extension reads the data of the home page, starter skills included', async () => {
  const data = await runBundled("import { homeData } from './home-data.mjs';\nconsole.log(JSON.stringify(homeData([], { starterFile: process.argv[2] })))");
  assert.deepEqual(data.problems, []);
  assert.equal(data.skillSource, 'starter');
  assert.equal(data.roadmapStatus.status, 'none');
});
