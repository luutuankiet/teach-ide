// The top comment of an exercise: check_comment.py passes a good one in every kind of file and
// names what is wrong in a broken twin, and the scripts agree on the file to open.
// Runs with uv, or with plain python3, which may lack a parser library: then the syntax of
// that kind of file is reported as not checked.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

const SCRIPTS = path.join(import.meta.dirname, '..', 'skills', 'teach-ide', 'scripts');
const CHECKER = path.join(SCRIPTS, 'check_comment.py');
const scratch = mkdtempSync(path.join(tmpdir(), 'top-comment-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

const run = (command, args) => spawnSync(command, args, { encoding: 'utf8', timeout: 180000, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
const hasUv = run('uv', ['--version']).status === 0;
const canImport = (library) => hasUv || run('python3', ['-c', `import ${library}`]).status === 0;
const has = { jinja2: canImport('jinja2'), yaml: canImport('yaml'), sqlglot: canImport('sqlglot') };

const KINDS = {
  'ex.py': { run: 'python3 ex.py', code: "def total(tins):\n    return 0\n\n\nprint('total:', total([2, 3]))\n" },
  'ex.sh': { run: 'bash ex.sh', code: 'total=0\necho "total: $total"\n' },
  'ex.js': { run: 'node ex.js', code: "const total = (tins) => 0;\nconsole.log('total:', total([2, 3]));\n" },
  'ex.ts': { run: 'node ex.ts', code: 'const total = (tins: number[]): number => 0;\nconsole.log(total([2, 3]));\n', parsed: false },
  'ex.sql': { run: 'duckdb -bail < ex.sql', code: 'select 0 as total from (values (2), (3)) as shelf(tins);\n', parsed: has.sqlglot },
  'models/tills.sql': { run: 'dbt run --select tills', code: "{{ config(materialized='view') }}\nselect 0 as total\n", parsed: has.jinja2 },
  'ex.yaml': { run: 'python3 show.py ex.yaml', code: 'shelf:\n  total: 0\n', parsed: has.yaml },
  Caddyfile: { run: 'caddy validate', code: ':8080 {\n\trespond "total: 0"\n}\n', parsed: false },
};

const taskText = (command) => `Story
  A corner shop counts its soup tins every evening and orders more at 20:00.
  The bad day: the count says 0 while five tins stand on the shelf, so the
  shop buys five too many.
  You are here: the count itself. The order step calls it and uses the answer.

Goal
  You will learn to add up a list. One count feeds every order.
  1. Replace the fixed 0 with the sum of the tins.
  2. Run it:

      │ cd <this folder>
      │ ${command} 2>&1 | tee out.txt

  Before your change it prints 0. It passes when out.txt shows a total of 5.
  Don't worry about empty shelves yet.

Read first
  - Adding up: https://example.com/a-long-address/that-cannot-be-split/into-two-lines/adding-up.html
    Read the first example.

In your codebase
  - shop/count.py:12
    The same sum, over the real shelf.
`;

function commented(entry, text = taskText(KINDS[entry].run)) {
  const { code } = KINDS[entry];
  const hashed = () => `${text.trimEnd().split('\n').map((line) => `# ${line}`.trimEnd()).join('\n')}\n\n${code}`;
  const forms = {
    'ex.py': () => `"""\n${text}"""\n${code}`,
    'ex.sh': () => `#!/usr/bin/env bash\n: <<'TASK'\n${text}TASK\n${code}`,
    'models/tills.sql': () => `{#\n${text}#}\n${code}`,
    'ex.yaml': hashed,
    Caddyfile: hashed,
  };
  return (forms[entry] ?? (() => `/*\n${text}*/\n${code}`))();
}

let count = 0;
function exercise(entry, source, lesson = { entry }) {
  const dir = path.join(scratch, String(++count), 'ex');
  mkdirSync(path.join(dir, '.grade'), { recursive: true });
  mkdirSync(path.dirname(path.join(dir, entry)), { recursive: true });
  writeFileSync(path.join(dir, '.grade', 'lesson.json'), JSON.stringify(lesson));
  writeFileSync(path.join(dir, entry), source);
  return dir;
}
function check(dir) {
  const done = hasUv ? run('uv', ['run', '--quiet', CHECKER, dir]) : run('python3', [CHECKER, dir]);
  return { code: done.status, out: done.stdout + done.stderr };
}
function entrypoint(dir) {
  const code = 'import sys; from pathlib import Path; sys.path.insert(0, sys.argv[1]); from check_types import entrypoint; print(entrypoint(Path(sys.argv[2])))';
  const done = run('python3', ['-c', code, SCRIPTS, dir]);
  assert.equal(done.status, 0, done.stderr);
  return done.stdout.trim();
}

for (const [entry, { parsed = true }] of Object.entries(KINDS)) {
  test(`a good comment in ${entry} is clean`, () => {
    const { code, out } = check(exercise(entry, commented(entry)));
    assert.equal(code, parsed ? 0 : 2, out);
    if (!parsed) assert.match(out, /NOT CHECKED/);
  });
}

test('a good comment may leave out the codebase, be a raw docstring or stand below a script header', () => {
  const text = taskText('python3 ex.py');
  const sources = {
    'no codebase places': commented('ex.py', text.slice(0, text.indexOf('\nIn your codebase'))),
    'raw docstring': `r${commented('ex.py', text.replace('add up a list', 'split on \\t'))}`,
    'script header': `#!/usr/bin/env python3\n# /// script\n# dependencies = []\n# ///\n${commented('ex.py')}`,
  };
  for (const [label, source] of Object.entries(sources)) {
    const { code, out } = check(exercise('ex.py', source));
    assert.equal(code, 0, `${label}: ${out}`);
  }
});

function swapped(entry, before, after) {
  const source = commented(entry);
  assert.ok(source.includes(before), `${entry} holds ${before}`);
  return source.replace(before, () => after);
}
const BROKEN = [
  ['ex.py', 'closes inside the text', swapped('ex.py', 'add up a list', 'write a """docstring"""'), 'ends the comment here'],
  ['ex.sh', 'unquoted heredoc', swapped('ex.sh', "'TASK'", 'TASK'), 'quote the heredoc word'],
  ['ex.js', 'closes inside the text', swapped('ex.js', 'shop/count.py:12', 'shop/*/count.js:12'), 'ends the comment here'],
  ['ex.ts', 'never closed', swapped('ex.ts', '*/\n', ''), 'never closes'],
  ['ex.sql', 'second comment opens', swapped('ex.sql', 'shop/count.py:12', 'shop/*.sql'), 'opens a second comment'],
  ['models/tills.sql', 'SQL comment around Jinja', swapped('models/tills.sql', '{#\n', '/*\n').replace('#}\n', '*/\n'), 'must open with {#'],
  ['ex.yaml', 'line without #', swapped('ex.yaml', '# Read first', 'Read first'), has.yaml ? 'does not parse' : 'closed too early'],
  ['ex.py', 'backslash', swapped('ex.py', 'add up a list', 'split on \\t'), 'backslash'],
  ['ex.py', 'closed after the code', `${swapped('ex.py', '"""\ndef', 'def')}"""\n`, 'nor indented two spaces'],
  ['ex.py', 'code does not parse', swapped('ex.py', 'def total(tins):', 'def total(tins)'), 'does not parse'],
  ['ex.py', 'code above the comment', `import os\n${commented('ex.py')}`, 'above all code'],
  ['ex.js', 'headings out of order', swapped('ex.js', 'Story\n', 'Goal\n').replace('\nGoal\n  You', '\nStory\n  You'), 'headings are'],
  ['ex.js', 'old heading', swapped('ex.js', 'Read first\n', 'Follow the data\n'), 'headings are'],
  ['ex.js', 'empty part', swapped('ex.js', '  - shop/count.py:12\n    The same sum, over the real shelf.\n', ''), 'nothing under the heading'],
  ['ex.js', 'backtick fence', swapped('ex.js', '      │ cd <this folder>', '  ```'), 'backtick fence'],
  ['ex.js', 'line over 80', swapped('ex.js', 'One count feeds', 'One and the same evening count feeds'), 'the limit is 80'],
  ['ex.js', 'points to a README', swapped('ex.js', 'Read the first example.', 'More in README.md.'), 'points to a README.md'],
];
for (const [entry, label, source, reason] of BROKEN) {
  test(`a broken comment in ${entry} is refused: ${label}`, () => {
    const { code, out } = check(exercise(entry, source));
    assert.equal(code, 1, out);
    assert.ok(out.includes(reason), out);
  });
}

test('an entry that is missing, no file or outside the folder is refused, and ex.py is used instead', () => {
  for (const lesson of [{}, { entry: 'x.py' }, { entry: '../outside.py' }]) {
    const dir = exercise('ex.py', commented('ex.py'), lesson);
    writeFileSync(path.join(dir, '..', 'outside.py'), commented('ex.py'));
    const { code, out } = check(dir);
    assert.equal(code, 1, out);
    assert.match(out, /not a file inside this folder/);
    assert.equal(entrypoint(dir), 'ex.py');
  }
});

test('a README left in a new exercise is refused, and the entry wins over it', () => {
  const dir = exercise('ex.py', commented('ex.py'));
  writeFileSync(path.join(dir, 'README.md'), 'Entrypoint: other.py\n');
  const { code, out } = check(dir);
  assert.equal(code, 1, out);
  assert.match(out, /README\.md: move its text/);
  assert.equal(entrypoint(dir), 'ex.py');
});

test('in an older exercise the README names the file', () => {
  const dir = exercise('main.py', 'print(1)\n', {});
  writeFileSync(path.join(dir, 'README.md'), '# 01-old\nEntrypoint: main.py\n');
  assert.equal(entrypoint(dir), 'main.py');
});
