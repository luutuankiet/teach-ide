// Starts a real editor with the packaged .vsix in an empty profile and drives it like a person.
// Needs xvfb. Usage: const editor = await openEditor({ app: '/path/to/VSCode-linux-x64', vsix, dir, workspace });
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import path from 'node:path';
import { chromium, type Browser, type Frame, type Page } from 'playwright-core';

export interface Options {
  /** Unpacked editor folder. */
  app: string;
  /** Left out: the profile starts without the extension; install() adds it later. */
  vsix?: string;
  /** Scratch folder for the profile. Reuse it to open the same profile again. */
  dir: string;
  workspace: string;
  env?: Record<string, string>;
  settings?: object;
  /** Lets the editor open its own Welcome tab, as it does for a person. */
  welcome?: boolean;
  /** Device pixels per CSS pixel: 2 for screenshots. */
  scale?: number;
}
const freePort = () => new Promise<number>((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function until<T>(what: string, check: () => T | Promise<T>, ms = 20_000): Promise<NonNullable<T>> {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) {
    const value = await Promise.resolve().then(check).catch(() => null);
    if (value) return value as NonNullable<T>;
  }
  throw new Error(`timed out: ${what}`);
}

export class Editor {
  readonly page: Page;
  private browser: Browser;
  private child: ChildProcess;
  private launch: { binary: string; flags: string[]; env: Record<string, string> };
  constructor(page: Page, browser: Browser, child: ChildProcess, launch: Editor['launch']) { this.page = page; this.browser = browser; this.child = child; this.launch = launch; }

  /** Hands a vscode:// or vscodium:// address to the running editor, as the operating system does, and allows it. */
  async openUri(uri: string) {
    const { binary, flags, env } = this.launch;
    const sent = spawn('xvfb-run', ['-a', binary, '--no-sandbox', '--disable-gpu', ...flags, '--open-url', '--', uri], { env, stdio: 'ignore' });
    const allow = this.page.locator('.monaco-dialog-box').getByRole('button', { name: 'Open', exact: true });
    await allow.waitFor({ timeout: 30_000 });
    await allow.click();
    if (sent.exitCode === null) await Promise.race([new Promise((done) => sent.once('exit', done)), sleep(10_000)]);
  }

  /** Installs the extension from the command line while the editor runs. */
  install(vsix: string) {
    const bin = path.join(path.dirname(this.launch.binary), 'bin');
    const cli = path.join(bin, readdirSync(bin).find((n) => /^(code|codium)$/.test(n))!);
    execFileSync(cli, [...this.launch.flags, '--install-extension', vsix], { env: this.launch.env, stdio: 'pipe' });
  }
  /** Opens a folder in a second window of the same editor. */
  async secondWindow(folder: string) {
    const { binary, flags, env } = this.launch;
    const known = this.browser.contexts()[0].pages();
    const sent = spawn('xvfb-run', ['-a', binary, '--no-sandbox', '--disable-gpu', ...flags, '--new-window', folder], { env, stdio: 'ignore' });
    const page = await until('the second window', () => this.browser.contexts()[0].pages().find((p) => !known.includes(p) && p.url().includes('workbench')), 60_000);
    await page.locator('.monaco-workbench').waitFor({ timeout: 60_000 });
    if (sent.exitCode === null) await Promise.race([new Promise((done) => sent.once('exit', done)), sleep(10_000)]);
    return new Editor(page, this.browser, this.child, this.launch);
  }

  /** The chat page, once its terminal code has run. */
  pane(): Promise<Frame> {
    return until('the chat pane', async () => {
      for (const frame of this.page.frames()) if (await frame.$('#picker').catch(() => null)) return frame;
    }, 40_000);
  }
  async command(title: string) {
    await this.page.keyboard.press('F1');
    await this.page.locator('.quick-input-widget input.input').fill(`>${title}`);
    await this.page.locator('.quick-input-list .monaco-list-row').first().waitFor();
    await sleep(400);
    await this.page.keyboard.press('Enter');
  }
  /** Drags the edge between the editor and the pane to the left. */
  async widenPane(by: number) {
    const box = (await this.page.locator('.part.auxiliarybar').boundingBox())!;
    const y = box.y + box.height / 2;
    await this.page.mouse.move(box.x - 1, y);
    await sleep(500);
    await this.page.mouse.down();
    await this.page.mouse.move(box.x - by, y, { steps: 10 });
    await this.page.mouse.up();
  }
  /** What the terminal shows, line by line. */
  async text() { return (await this.pane()).evaluate(() => [...document.querySelectorAll('.xterm-rows > div')].map((d) => d.textContent ?? '').join('\n')); }
  see(words: string, ms?: number) { return until(`"${words}" in the terminal`, async () => (await this.text()).includes(words), ms); }
  /** Page position of some words in the terminal, or of their end. */
  async at(words: string, end = false) {
    const frame = await this.pane();
    const element = await until(`position of "${words}"`, async () => {
      const at = await frame.evaluate((w) => {
        const rows = [...document.querySelectorAll('.xterm-rows > div')];
        const row = rows.findIndex((d) => d.textContent?.includes(w));
        if (row < 0) return null;
        const screen = document.querySelector('.xterm-screen')!.getBoundingClientRect();
        const range = document.createRange();
        const measure = rows[row].firstElementChild ?? rows[row];
        range.selectNodeContents(measure);
        const cell = range.getBoundingClientRect().width / (measure.textContent!.length || 1);
        const height = rows[row].getBoundingClientRect().height;
        return { x: screen.x + rows[row].textContent!.indexOf(w) * cell, y: screen.y + (row + 0.5) * height, cell };
      }, words);
      return at;
    });
    const box = { x: 0, y: 0 };
    for (let f: Frame | null = frame; f?.parentFrame(); f = f.parentFrame()) {
      const b = await (await f.frameElement()).boundingBox();
      if (b) { box.x = b.x; box.y = b.y; break; } // boundingBox is already relative to the main page
    }
    return { x: box.x + element.x + (end ? words.length * element.cell : element.cell / 2), y: box.y + element.y };
  }
  async click(words: string) { const p = await this.at(words); await this.page.mouse.move(p.x + 4, p.y); await sleep(300); await this.page.mouse.click(p.x + 4, p.y); }
  async drag(words: string) {
    const [from, to] = [await this.at(words), await this.at(words, true)];
    await this.page.mouse.move(from.x - 3, from.y);
    await this.page.mouse.down();
    await this.page.mouse.move((from.x + to.x) / 2, from.y, { steps: 5 });
    await this.page.mouse.move(to.x, to.y, { steps: 5 });
    await this.page.mouse.up();
  }
  /** Active tab and cursor place, as the editor itself shows them. */
  async place() {
    const tab = await this.page.locator('.tab.active .label-name').first().textContent({ timeout: 500 }).catch(() => '');
    const cursor = await this.page.locator('#status\\.editor\\.selection').textContent({ timeout: 500 }).catch(() => '');
    return `${tab} ${cursor}`.trim();
  }
  /** The real clipboard, read by pasting into a new file. */
  async clipboard() {
    await this.command('File: New Untitled Text File');
    const lines = this.page.locator('.editor-instance .view-lines').last();
    await lines.waitFor();
    await sleep(500);
    await this.page.keyboard.press('Control+V');
    await sleep(700);
    // The editor may wrap a long line on screen, and each drawn row reads as a line of its own: join them.
    const text = (await lines.innerText()).replaceAll('\u00a0', ' ').replaceAll('\n', '');
    await this.page.keyboard.press('Control+A');
    await this.page.keyboard.press('Delete');
    await this.command('View: Close Editor');
    return text;
  }
  shot(file: string) { return this.page.screenshot({ path: file }); }
  /** Closes the window the way a person does, so extensions are shut down properly. */
  async close() {
    const gone = new Promise((done) => this.child.once('exit', done));
    // The palette has no command to exit. The editor exits after its last window closes; killing it loses the layout and terminals.
    const others = this.browser.contexts()[0].pages().filter((p) => p !== this.page && p.url().includes('workbench'));
    for (const window of [...others.map((p) => new Editor(p, this.browser, this.child, this.launch)), this as Editor]) {
      await Promise.race([window.command('View: Close Window').catch(() => {}), sleep(5000)]);
    }
    if (await Promise.race([gone.then(() => true), sleep(15_000)]) !== true) { process.kill(-this.child.pid!, 'SIGTERM'); await gone; }
    await this.browser.close().catch(() => {});
  }
}

export async function openEditor(o: Options): Promise<Editor> {
  const [data, extensions, home] = ['data', 'extensions', 'home'].map((n) => path.join(o.dir, n));
  const env: Record<string, string> = {};
  for (const key of ['PATH', 'LANG', 'SHELL']) if (process.env[key]) env[key] = process.env[key]!;
  Object.assign(env, { HOME: home, XDG_CONFIG_HOME: `${home}/.config`, CLAUDE_CONFIG_DIR: `${home}/.claude`, ...o.env });
  const firstStart = !existsSync(data) && !!o.vsix;
  if (!existsSync(data)) {
    for (const folder of [`${data}/User`, extensions, home]) mkdirSync(folder, { recursive: true });
    if (o.settings) writeFileSync(`${data}/User/settings.json`, JSON.stringify(o.settings));
    const cli = path.join(o.app, 'bin', readdirSync(path.join(o.app, 'bin')).find((n) => /^(code|codium)$/.test(n))!);
    if (o.vsix) execFileSync(cli, ['--user-data-dir', data, '--extensions-dir', extensions, '--install-extension', o.vsix], { env, stdio: 'pipe' });
  }
  const binary = ['code', 'codium'].map((n) => path.join(o.app, n)).find(existsSync)!;
  const port = await freePort();
  const child = spawn('xvfb-run', ['-a', '-s', '-screen 0 2880x1800x24', binary, '--no-sandbox', '--disable-gpu', '--user-data-dir', data, '--extensions-dir', extensions,
    `--remote-debugging-port=${port}`, `--force-device-scale-factor=${o.scale ?? 1}`, '--window-size=1440,900', '--disable-updates', '--disable-telemetry', ...(o.welcome ? [] : ['--skip-welcome']), o.workspace], { env, stdio: 'ignore', detached: true });
  const browser = await until('the editor', () => chromium.connectOverCDP(`http://127.0.0.1:${port}`), 60_000);
  const page = await until('the window', () => browser.contexts()[0]?.pages().find((p) => p.url().includes('workbench')), 60_000);
  await page.locator('.monaco-workbench').waitFor({ timeout: 60_000 });
  // VS Code covers a new profile with its own sign-in dialog.
  const skip = page.getByText('Continue without Signing In');
  if (await skip.waitFor({ timeout: 6000 }).then(() => true, () => false)) {
    await skip.click();
    await sleep(1000);
    await page.keyboard.press('Escape');
  }
  const editor = new Editor(page, browser, child, { binary, flags: ['--user-data-dir', data, '--extensions-dir', extensions], env });
  // The first start opens the exercise list, then the walkthrough, and each takes the keyboard, which closes a command list. The chat pane comes last.
  if (firstStart) await editor.pane();
  return editor;
}

/** Shows the exercise list. A window can come back on the Explorer, where the folders have the same names as the exercises. */
export async function openList(page: Page): Promise<void> {
  const tab = page.locator('.part.activitybar').getByRole('tab', { name: /teach-ide/i });
  await tab.waitFor({ timeout: 40_000 });
  const title = page.locator('.part.sidebar .composite.title', { hasText: /teach-ide/i });
  if (await tab.getAttribute('aria-selected') !== 'true') await tab.click();
  // On its first start the extension opens this list too. If it did so just before the click, the click hid the side bar: click once more.
  if (await title.waitFor({ timeout: 5000 }).then(() => true, () => false)) return;
  await tab.click();
  await title.waitFor();
}
