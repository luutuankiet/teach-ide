// Invoking a skill puts its whole SKILL.md in the chat, and the description of a
// skill Claude may start by itself loads in every session. Keep both small, and
// keep every file they name real.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const SKILLS = path.join(import.meta.dirname, '..', 'skills');
const LIMITS = {
  'teach-ide': { page: 3072, description: 480 },
  'pair-programming': { page: 6400, description: 760 },
};
const read = (...parts) => readFileSync(path.join(SKILLS, ...parts), 'utf8');

for (const [skill, limit] of Object.entries(LIMITS)) {
  test(`${skill}: SKILL.md and its description stay small`, () => {
    const page = read(skill, 'SKILL.md');
    const description = /^description: (.+)$/m.exec(page)[1];
    assert.ok(Buffer.byteLength(page) <= limit.page, `SKILL.md has ${Buffer.byteLength(page)} bytes, the limit is ${limit.page}: move detail to the file for its path`);
    assert.ok(description.length <= limit.description, `the description has ${description.length} characters, the limit is ${limit.description}`);
  });

  test(`${skill}: every file it names exists, and every page is named`, () => {
    const folder = path.join(SKILLS, skill);
    const pages = readdirSync(folder).filter((file) => file.endsWith('.md'));
    const elsewhere = /^(README|GLOSSARY|CONTEXT|prompt|task)\.md$/;
    const named = new Set();
    for (const page of pages) {
      for (const [, file] of read(skill, page).matchAll(/`((?:templates\/|scripts\/)?[\w-]+\.(?:md|py|mjs))`/g)) {
        const mine = file.includes('/') || (file.endsWith('.md') && !elsewhere.test(file));
        if (mine) assert.ok(existsSync(path.join(folder, file)), `${page} names ${file}, which does not exist`);
        named.add(file);
      }
      for (const [, file] of read(skill, page).matchAll(/\]\(([\w-]+\.md)\)/g)) { assert.ok(existsSync(path.join(folder, file)), `${page} links ${file}`); named.add(file); }
    }
    // Claude Code fills this variable in SKILL.md only; in any other page a shell would see it empty.
    for (const page of pages) if (page !== 'SKILL.md') assert.ok(!read(skill, page).includes('${CLAUDE_'), `${page} uses a variable that only works in SKILL.md`);
    for (const page of pages) if (page !== 'SKILL.md') assert.ok(named.has(page), `no page names ${page}, so nobody will read it`);
  });
}
