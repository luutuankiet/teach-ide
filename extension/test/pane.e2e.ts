// The chat pane, end to end, in a real editor with the packaged .vsix and the stub claude.
// Usage: xvfb needed. node --experimental-strip-types test/pane.e2e.ts <editor folder> <vsix> <scratch folder> <screenshot folder>
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { openEditor, until, type Editor } from './editor.ts';

const [app, vsix, scratch, shots] = process.argv.slice(2).map((p) => path.resolve(p));
const stub = path.join(import.meta.dirname, 'stub-claude.mjs');
const socket = `teach-ide-e2e-${process.pid}`;
const only = process.env.ONLY?.split(',');
let failed = 0;

function options(name: string, tmux: boolean, env: Record<string, string> = {}) {
  const dir = path.join(scratch, name);
  rmSync(dir, { recursive: true, force: true });
  const workspace = path.join(dir, 'practice & notes'); // a name that needs care in links
  mkdirSync(workspace, { recursive: true });
  writeFileSync(path.join(workspace, 'solution.py'), Array.from({ length: 20 }, (_, i) => `value_${i + 1} = ${i + 1}`).join('\n'));
  const settings = { 'teachIde.claudePath': stub, 'teachIde.tmux': tmux, 'security.workspace.trust.enabled': false, 'workbench.startupEditor': 'none', 'git.enabled': false };
  return { app, vsix, dir, workspace, settings, env: { TEACH_IDE_TMUX_SOCKET: socket, STUB_LOG: path.join(dir, 'stub.log'), STUB_PLUGIN: '1', STUB_LINK_BASE: process.env.STUB_LINK_BASE ?? '', ...env } };
}
const events = (o: { env: Record<string, string> }) => readFileSync(o.env.STUB_LOG, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
async function check(name: string, body: () => Promise<unknown>, editor?: Editor) {
  try { const note = await body(); console.log(`PASS ${name}${typeof note === 'string' ? `: ${note}` : ''}`); }
  catch (e) { failed++; console.log(`FAIL ${name}: ${String(e).split('\n')[0].slice(0, 220)}`); await editor?.shot(path.join(shots, `fail-${name.replace(/\W+/g, '-')}.png`)).catch(() => {}); }
}
const expect = (ok: unknown, what: string) => { if (!ok) throw new Error(what); };
const newChat = async (e: Editor) => { await e.command('teach-ide: New chat'); await e.see('Stub Claude', 30_000); };
async function copies(e: Editor, want: string) {
  const pane = await e.pane();
  await pane.locator('#card.open').waitFor({ timeout: 8000 });
  return async () => { await pane.locator('#copy').click(); await pane.getByText('Copied', { exact: true }).waitFor(); const got = await e.clipboard(); expect(got.trim() === want, `clipboard has ${JSON.stringify(got)}`); return got.trim(); };
}

async function fullScreen(name: string, tmux: boolean) {
  const o = options(name, tmux);
  let e = await openEditor(o);
  await check(`${name}: chat starts full screen`, async () => { await newChat(e); await e.see('history line 3'); await e.shot(path.join(shots, `${name}-chat.png`)); const s = events(o).find((x) => x.event === 'start'); expect(!!s.env.TMUX === tmux, 'tmux use is wrong'); return Object.keys(s.env).join(' '); }, e);
  await check(`${name}: resize`, async () => { const size = async () => /size (\d+x\d+)/.exec(await e.text())?.[1]; const a = await size(); await e.widenPane(160); return until('a new size', async () => { const b = await size(); return b && b !== a && `${a} to ${b}`; }); }, e);
  await check(`${name}: wheel`, async () => { const p = await e.at('history line 3'); await e.page.mouse.move(p.x, p.y); await e.page.mouse.wheel(0, 400); await until('scrolling', async () => !(await e.text()).includes('history line 0\n')); }, e);
  await check(`${name}: zoom`, async () => {
    const pane = await e.pane();
    const width = async () => Number(/size (\d+)x/.exec(await e.text())?.[1]);
    const before = await width();
    for (let i = 0; i < 3; i++) await pane.locator('#zoom-out').click();
    const more = await until('more columns', async () => { const w = await width(); return w > before && w; });
    const shown = await pane.locator('#zoom-reset').innerText();
    expect(parseInt(shown) < 100, `shows ${shown}`);
    const saved = () => JSON.parse(readFileSync(path.join(o.dir, 'data/User/settings.json'), 'utf8'))['teachIde.chatFontSize'];
    const size = await until('the saved setting', saved);
    await e.shot(path.join(shots, `${name}-zoom.png`));
    for (let i = 0; i < 6; i++) await pane.locator('#zoom-in').click();
    const fewer = await until('fewer columns', async () => { const w = await width(); return w < before && w; });
    const larger = await pane.locator('#zoom-reset').innerText();
    expect(parseInt(larger) > 100, `shows ${larger}`);
    await until('the larger saved setting', () => saved() === size + 6);
    await e.shot(path.join(shots, `${name}-zoom-in.png`));
    for (let i = 0; i < 6; i++) await pane.locator('#zoom-out').click();
    await until('the smaller size again', async () => await width() > before && saved() === size);
    return `${before} to ${more} columns, ${shown}, font ${size}; then ${fewer} columns, ${larger}, font ${size + 6}`;
  }, e);
  await check(`${name}: scroll buttons`, async () => {
    const pane = await e.pane();
    const top = async () => Number(/history line (\d+)/.exec(await e.text())?.[1]);
    await pane.locator('#scroll-end').click();
    await until('the end', async () => await top() === 0 || null);
    for (const [id, line] of [['up', 10], ['up', 20], ['down', 10], ['end', 0]] as const) {
      await pane.locator(`#scroll-${id}`).click();
      await until(`line ${line} after ${id}`, async () => await top() === line);
    }
    await e.page.keyboard.type('kept'); // the buttons leave the keyboard in the prompt
    await e.see('> kept');
    await e.page.keyboard.press('Enter');
  }, e);
  await check(`${name}: Shift+Enter`, async () => { await e.click('history line 5'); await e.page.keyboard.type('one'); await e.page.keyboard.press('Shift+Enter'); await e.page.keyboard.type('two'); await e.page.keyboard.press('Enter'); await e.see('sent "one\\ntwo"'); }, e);
  await check(`${name}: OSC 52 copy card`, async () => { await e.page.keyboard.type('copy'); await e.page.keyboard.press('Enter'); const press = await copies(e, 'copied by the full screen program: café'); await e.shot(path.join(shots, `${name}-card.png`)); return press(); }, e);
  await check(`${name}: link opens file and line`, async () => { await e.click('solution.py:7'); await until('line 7', async () => /solution\.py.*Ln 7\b/.test(await e.place())); await e.shot(path.join(shots, `${name}-link.png`)); return e.place(); }, e);
  await e.close();
  e = await openEditor(o);
  await check(`${name}: after closing the window`, async () => {
    await e.page.locator('.part.auxiliarybar .composite.title .action-item.checked', { hasText: 'teach-ide chat' }).waitFor(); // the pane is back by itself
    const pane = await e.pane();
    await until('the saved zoom', async () => parseInt(await pane.locator('#zoom-reset').innerText()) < 100);
    if (tmux) { await e.see('sent "copy"'); expect(events(o).filter((x) => x.event === 'start').length === 1, 'claude was started again'); }
    else { await pane.locator('#resume').click(); await e.see('resumed'); const [a, b] = events(o).filter((x) => x.event === 'start'); expect(b.args.includes('--resume') && a.args.includes(b.args[b.args.indexOf('--resume') + 1]), 'another session id'); }
    await pane.locator('#zoom-reset').click();
    await until('100%', async () => await pane.locator('#zoom-reset').innerText() === '100%');
    await e.shot(path.join(shots, `${name}-back.png`));
  }, e);
  await check(`${name}: stop leaves no row`, async () => { const pane = await e.pane(); await pane.locator('#stop').click(); await pane.getByText('Start a chat', { exact: true }).waitFor(); const { pid } = events(o).filter((x) => x.event === 'start').at(-1); await until('the process to end', () => { try { process.kill(pid, 0); return false; } catch { return true; } }); }, e);
  await e.close();
}

async function plain(name: string, tmux: boolean) {
  const o = options(name, tmux, { STUB_PLAIN: '1' });
  const e = await openEditor(o);
  await check(`${name}: drag to copy`, async () => { await newChat(e); await e.drag('plain line can be copied'); const press = await copies(e, 'plain line can be copied'); await e.shot(path.join(shots, `${name}-card.png`)); return press(); }, e);
  await check(`${name}: link`, async () => { await e.click('solution.py:7'); await until('line 7', async () => /solution\.py.*Ln 7\b/.test(await e.place())); return e.place(); }, e);
  await check(`${name}: editor link from outside`, async () => {
    const base = events(o).find((x) => x.event === 'start').env.TEACH_IDE_LINK_BASE;
    await e.openUri(`${base}?path=${encodeURIComponent(path.join(o.workspace, 'solution.py'))}&line=12&endLine=14`);
    await until('line 12', async () => /solution\.py.*Ln 1[2-4]\b/.test(await e.place()));
    await e.shot(path.join(shots, `${name}-uri.png`));
    return `${base} ${await e.place()}`;
  }, e);
  await e.close();
}

async function history(name: string, tmux: boolean) {
  const o = options(name, tmux, { STUB_PLAIN: '1', STUB_LONG: '1' });
  const e = await openEditor(o);
  await check(`${name}: scroll buttons without full screen`, async () => {
    await e.command('teach-ide: New chat');
    await e.see('plain line can be copied', 30_000);
    const pane = await e.pane();
    const newest = async () => (await e.text()).includes('plain line can be copied');
    await pane.locator('#scroll-down').click(); // nothing below: must do nothing
    await pane.locator('#scroll-up').click();
    await until('older lines', async () => !await newest() && (await e.text()).includes('old line'));
    await pane.locator('#scroll-down').click();
    await until('newest line after down', newest);
    for (let i = 0; i < 3; i++) await pane.locator('#scroll-up').click();
    await until('older lines again', async () => !await newest());
    await e.shot(path.join(shots, `${name}.png`));
    await pane.locator('#scroll-end').click();
    await until('newest line after end', newest);
    await e.page.keyboard.type('typed after');
    await e.see('typed after');
  }, e);
  await e.close();
}

async function fallback() {
  const o = options('fallback', false, { TEACH_IDE_NO_PTY: '1' });
  const e = await openEditor(o);
  await check('fallback: chat in an editor tab', async () => { await e.command('teach-ide: New chat'); await until('the stub to start', () => events(o).length > 0); const s = events(o)[0]; expect(s.env.TEACH_IDE_CHAT === '1' && s.env.TEACH_IDE_LINK_BASE, 'no chat environment'); await e.page.locator('.editor-instance .xterm, .terminal-editor .xterm').first().waitFor(); await e.shot(path.join(shots, 'fallback.png')); }, e);
  await e.close();
}

const runs: Record<string, () => Promise<void>> = { tmux: () => fullScreen('tmux', true), direct: () => fullScreen('direct', false), plain: () => plain('plain', false), 'plain-tmux': () => plain('plain-tmux', true), history: () => history('history', false), 'history-tmux': () => history('history-tmux', true), fallback };
mkdirSync(shots, { recursive: true });
try { for (const [name, go] of Object.entries(runs)) if (!only || only.includes(name)) await go().catch((e) => { failed++; console.log(`FAIL ${name}: ${String(e).split('\n')[0]}`); }); }
finally { try { execFileSync('tmux', ['-L', socket, 'kill-server'], { stdio: 'ignore' }); } catch { /* none was started */ } }
process.exit(failed ? 1 : 0);
