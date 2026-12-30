// Is this tag ready to publish? Usage: node scripts/check-release.mjs v0.1.0
// Stores never take the same version twice, so mistakes must show before anything is published.
import { existsSync, readFileSync } from 'node:fs';

const tag = process.argv[2] ?? '';
const root = new URL('../', import.meta.url);
const read = (file) => (existsSync(new URL(file, root)) ? readFileSync(new URL(file, root), 'utf8') : '');
const problems = [];

for (const file of ['extension/package.json', 'plugin/.claude-plugin/plugin.json']) {
  const { version } = JSON.parse(read(file));
  if (tag !== `v${version}`) problems.push(`${file} has version ${version}, the tag is "${tag}"`);
}

const notes = `releases/${tag}.md`;
if (!read(notes)) problems.push(`${notes} is missing or empty`);
if (!read('extension/CHANGELOG.md').includes(`## ${tag.slice(1)}\n`)) problems.push(`extension/CHANGELOG.md has no entry for ${tag.slice(1)}`);

const imagesIn = (file) => new Set([...read(file).matchAll(/docs\/images\/[\w.-]+/g)].map((match) => match[0]));

// Every release shows its highlights in pictures: see docs/reference/releasing.md.
const highlights = imagesIn(notes);
if (!highlights.size) problems.push(`${notes} has no screenshot`);
for (const file of ['README.md', 'extension/README.md']) {
  if (highlights.size && ![...imagesIn(file)].some((image) => highlights.has(image))) problems.push(`${file} shows none of the screenshots in ${notes}`);
}

for (const file of ['README.md', 'extension/README.md', notes]) {
  const text = read(file);
  const images = imagesIn(file);
  for (const image of images) if (!existsSync(new URL(image, root))) problems.push(`${file} shows ${image}, which does not exist`);
  const pins = new Set([...text.matchAll(/raw\.githubusercontent\.com\/luutuankiet\/teach-ide\/([^/]+)\//g)].map((match) => match[1]));
  for (const pin of pins) if (pin !== tag) problems.push(`${file} has image links for ${pin}, not ${tag}`);
}

for (const problem of problems) console.error(`- ${problem}`);
console.log(problems.length ? `${tag} is not ready` : `${tag} is ready`);
process.exitCode = problems.length ? 1 : 0;
