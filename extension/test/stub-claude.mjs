#!/usr/bin/env node
// A stand-in for `claude`, so the pane can be tested without an account.
// STUB_PLAIN=1 prints like an ordinary program; otherwise it is a full screen one. STUB_LOG gets one JSON line per event. STUB_LINK_BASE makes its link one of another editor.
// STUB_MODE names a file with one word: pass, long (a pass with a long message), retry, unreadable or slow (how a check ends), or signed-out. STUB_PLUGIN=1: the plugin is installed, so the editor does not offer it.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const after = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
const log = (event, more = {}) => process.env.STUB_LOG && appendFileSync(process.env.STUB_LOG, JSON.stringify({ event, ...more }) + '\n');
const say = (text) => { console.log(text); process.exit(0); };

if (args.includes('--version')) say('9.9.9 (Claude Code)');
if (args.includes('--help')) say('--plugin-dir --session-id --resume --settings');
const mode = process.env.STUB_MODE && existsSync(process.env.STUB_MODE) ? readFileSync(process.env.STUB_MODE, 'utf8').trim() : 'pass';
if (args[0] === 'auth') say(JSON.stringify({ loggedIn: mode !== 'signed-out' }));
const installed = path.join(process.env.HOME, 'stub-plugin-installed');
if (args[0] === 'plugin' && args[1] === 'install') { log('install', { args }); writeFileSync(installed, ''); say('installed'); }
if (args[0] === 'plugin') say(process.env.STUB_PLUGIN || existsSync(installed) ? '[{"id":"teach-ide@teach-ide","enabled":true}]' : '[]');

const id = after('--session-id') ?? after('--resume') ?? crypto.randomUUID();
const folder = path.join(process.env.CLAUDE_CONFIG_DIR ?? path.join(process.env.HOME, '.claude'), 'projects', 'stub');
const transcript = path.join(folder, `${id}.jsonl`);
if (args.includes('--resume') && !existsSync(transcript)) say(`No conversation found with session ID: ${id}`);
mkdirSync(folder, { recursive: true });
appendFileSync(transcript, '{"type":"user"}\n');
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => /^(TEACH_IDE|TERM$|COLORTERM$|TMUX$|VSCODE|ELECTRON)/.test(k)));
log('start', { args, cwd: process.cwd(), env, pid: process.pid });

if (args.includes('-p')) {
  const line = (event) => console.log(JSON.stringify({ session_id: id, ...event }));
  line({ type: 'system', subtype: 'init' });
  line({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: 'python3 .grade/check.py' } }] } });
  await new Promise((done) => setTimeout(done, mode === 'slow' ? 60_000 : 2500));
  const message = { pass: 'Your submission is correct! get() returns 0 for a name that is not on the menu.', retry: 'Close! "bagel" is not on the menu yet, so the lookup stops there. Which dictionary method takes a default?', long: `Yes! ${'x'.repeat(400)} ${'Every order gets its line. '.repeat(120)}` }[mode];
  line({ type: 'result', result: message ? `Ran the check.\n${JSON.stringify({ verdict: mode === 'long' ? 'pass' : mode, message })}` : 'I could not decide.' });
  process.exit(0);
}

const plain = !!process.env.STUB_PLAIN;
const target = path.join(process.cwd(), 'solution.py');
const link = `\x1b]8;;${process.env.STUB_LINK_BASE || process.env.TEACH_IDE_LINK_BASE}?path=${encodeURIComponent(target)}&line=7\x1b\\\x1b[4;38;2;80;200;255msolution.py:7\x1b[0m\x1b]8;;\x1b\\`;
log('link', { base: process.env.STUB_LINK_BASE || process.env.TEACH_IDE_LINK_BASE });
const head = ['\x1b[1;38;2;217;119;87mStub Claude\x1b[0m', `\x1b[31mred \x1b[32mgreen \x1b[33myellow \x1b[34mblue\x1b[0m`, `Look at ${link} first.`];
let typed = '';
let scroll = 0;
let last = '';

function paint() {
  const [cols, rows] = process.stdout.getWindowSize();
  const input = typed.split('\n');
  const lines = [...head, `size ${cols}x${rows} ${args.includes('--resume') ? 'resumed' : 'new'} ${last}`];
  for (let i = 0; lines.length < rows - input.length - 1; i++) lines.push(`history line ${i + scroll}`);
  lines.push('-'.repeat(cols - 1), ...input.map((l, i) => (i ? '  ' : '> ') + l));
  process.stdout.write('\x1b[H' + lines.map((l) => `${l}\x1b[K`).join('\r\n') + '\x1b[J');
}
const copy = (text) => process.stdout.write(`\x1b]52;c;${Buffer.from(text).toString('base64')}\x07`);

process.stdin.setRawMode(true);
if (plain) process.stdout.write([...head, ...(process.env.STUB_LONG ? Array.from({ length: 200 }, (_, i) => `old line ${i + 1}.`) : []), 'This plain line can be copied.', ''].join('\r\n') + '\r\n');
else { process.stdout.write('\x1b[?1049h\x1b[?1000h\x1b[?1002h\x1b[?1006h\x1b[?2004h'); paint(); process.stdout.on('resize', paint); }
process.on('SIGHUP', () => { log('hangup'); process.exit(0); });

process.stdin.on('data', (chunk) => {
  let text = String(chunk);
  log('input', { text });
  text = text.replace(/\x1b\[<(\d+);(\d+);(\d+)([Mm])/g, (_all, button) => {
    if (button === '64') scroll = Math.max(0, scroll - 1);
    if (button === '65') scroll += 1;
    return '';
  }).replace(/\x1b\[(5~|6~|1;5F)/g, (_all, key) => {
    scroll = key === '1;5F' ? 0 : Math.max(0, scroll + (key === '5~' ? 10 : -10)); // pages back from the newest line
    return '';
  }).replace(/\x1b\[20[01]~/g, '').replaceAll('\x1b\r', '\n');
  for (const key of text) {
    if (key === '\x03') process.exit(0);
    else if (key === '\r') {
      if (typed === 'copy') copy('copied by the full screen program: caf\u00e9');
      if (typed === 'exit') { process.stdout.write('\x1b[?1049l\x1b[?1000l\x1b[?1002l\x1b[?1006l'); process.exit(0); }
      last = `sent ${JSON.stringify(typed)}`;
      typed = '';
    } else if (key === '\n' || key >= ' ') typed += key;
  }
  if (plain) process.stdout.write(text.replaceAll('\r', '\r\n')); else paint();
});
