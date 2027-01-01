// Does keyword search find the right things, and survive any text?
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { openHome } from '../src/home/home.ts';
import { MAX_QUERY, readMessage } from '../src/home/messages.ts';
import { indexOf, search } from '../src/home/search.ts';
import { parts } from '../webview/home/search/words.ts';
import { ODD, QUERIES, searchFixture } from './search-fixture.ts';

const index = indexOf(searchFixture(60));
const first = (query: string) => search(index, query).hits[0];

test('starts of words, other names, slips and several words find their item', () => {
  assert.equal(first('idempotnet').id, 'loads.idempotent');
  assert.deepEqual([first('cte').kind, first('a11y').id, first('reliable').kind], ['skill', 'loads.access', 'roadmap']);
  assert.deepEqual(first('genrator').marks, ['generator']);
  assert.equal(search(index, 'genrator').isExact, false);
  assert.equal(first('idempotent').state, 'learning');
  assert.deepEqual(search(index, 'zzzz'), { hits: [], total: 0, isExact: false, isNamed: false, noSuchName: null });
});

test('what was found can be marked in the text that is shown', () => {
  for (const query of QUERIES) for (const hit of search(index, query).hits) {
    for (const text of [hit.title, hit.place, hit.line]) assert.equal(parts(text, hit.marks).map((p) => p.text).join(''), text);
  }
  assert.deepEqual(parts('Uses row_number here', ['row number']).filter((p) => p.isMark).map((p) => p.text), ['row_number']);
});

test('odd text never throws, with a database and without', async () => {
  const root = fs.mkdtempSync(path.join(tmpdir(), 'home-search-'));
  process.env.HOME = root; process.env.XDG_CONFIG_HOME = path.join(root, 'config');
  delete process.env.GH_MD_EDITOR_HOME;
  const blocked = path.join(root, 'a-file');
  fs.writeFileSync(blocked, '');
  const answers = [];
  for (const [folder, storage] of [[path.join(root, 'db'), 'file'], [path.join(blocked, 'db'), 'memory']]) {
    const home = await openHome({ folder, projects: () => [], starterFile: path.resolve(import.meta.dirname, '../../plugin/skills/teach-ide/scripts/skill-map.json'), workerFile: path.join(import.meta.dirname, '../src/home/worker.ts') });
    assert.equal((await home.search('design')).total, 0); // nothing read yet
    await home.refresh();
    assert.equal(home.status.storage, storage);
    assert.ok((await home.search('design')).total > 0);
    answers.push(await Promise.all([...ODD, 'design', 'tset'].map((query) => home.search(query))));
    await home.close();
  }
  assert.deepEqual(answers[0], answers[1]);
  fs.rmSync(root, { recursive: true });
});

test('a search message is checked', () => {
  const good = { type: 'search', id: 1, query: 'a' };
  assert.deepEqual(readMessage(good), good);
  for (const change of [{ id: '1' }, { id: 1.5 }, { query: 1 }, { query: 'x'.repeat(MAX_QUERY + 1) }, { more: 1 }]) assert.equal(readMessage({ ...good, ...change }), null);
});
