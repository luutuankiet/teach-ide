// Copies files from gh-md-editor into src/lib/web/ and records the commit each came from.
//   node web-copies.mjs copy <gh-md-editor folder> <ref> <path>...   copy files as they are
//   node web-copies.mjs record <path> "<what was changed and why>"   accept a change made to a copy
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FOLDER = path.join(import.meta.dirname, 'src/lib/web');
const RECORD = path.join(FOLDER, 'copies.json');
const hash = (text) => createHash('sha256').update(text).digest('hex');
const readRecord = () => (existsSync(RECORD) ? JSON.parse(readFileSync(RECORD, 'utf8')) : {});
const writeRecord = (record) => writeFileSync(RECORD, `${JSON.stringify(Object.fromEntries(Object.entries(record).sort()), null, 2)}\n`);

/** Every problem with the copies, one line each. Empty when all are recorded. */
export function problems(folder = FOLDER, record = readRecord()) {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== 'copies.json')
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));
  const found = files.filter((file) => !record[file]).map((file) => `${file}: not recorded`);
  for (const [file, { sha256 }] of Object.entries(record)) {
    if (!files.includes(file)) found.push(`${file}: recorded, but missing`);
    else if (hash(readFileSync(path.join(folder, file))) !== sha256) found.push(`${file}: edited after it was recorded`);
  }
  return found;
}

function copy(repo, ref, files) {
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const commit = git('rev-parse', `${ref}^{commit}`).trim(), record = readRecord();
  for (const file of files) {
    const old = record[file];
    if (old?.changed) {
      // Copying again would lose our changes: show what is new there, to bring over by hand.
      console.log(`${file}: changed here (${old.changed}). New in gh-md-editor since ${old.commit}:\n${git('diff', old.commit, commit, '--', file) || 'nothing'}`);
      continue;
    }
    const text = git('show', `${commit}:${file}`), target = path.join(FOLDER, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text);
    record[file] = { commit, sha256: hash(text) };
  }
  writeRecord(record);
}

function accept(file, changed) {
  const record = readRecord();
  if (!record[file] || !changed) throw new Error('usage: record <a copied path> "<what was changed and why>"');
  record[file] = { ...record[file], sha256: hash(readFileSync(path.join(FOLDER, file))), changed };
  writeRecord(record);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  if (command === 'copy' && rest.length > 2) copy(rest[0], rest[1], rest.slice(2));
  else if (command === 'record') accept(rest[0], rest[1]);
  else throw new Error('usage: copy <gh-md-editor folder> <ref> <path>... | record <path> "<reason>"');
}
