// Opens one of our built pages in headless Chromium, with its real HTML and content rule but without an editor.
//   const page = await openPage({ html: mapPage, name: 'map', answer: (message) => ('ready' in message ? { input } : null) });
//   page.sent: every message the page posted. page.problems: console errors, page errors, content rule violations.
//   await page.send(message): what the extension would post. await page.theme('light'): what the editor does on a theme change.
// CHROMIUM_PATH names another Chromium than the one of this Playwright version.
// `npm run build` first. Nothing listens on a port, so any number of these can run at once. Close it with `await page.close()`.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from 'playwright-core';
import type { PageFiles } from '../src/result-page.ts';

const ORIGIN = 'https://webview.test';
const DIST = path.join(import.meta.dirname, '../dist');
export const THEMES = {
  dark: { 'editor-background': '#1f1f1f', foreground: '#cccccc', descriptionForeground: '#9d9d9d', 'panel-border': '#2b2b2b', 'textLink-foreground': '#4daafc', 'charts-orange': '#d18616' },
  light: { 'editor-background': '#ffffff', foreground: '#3b3b3b', descriptionForeground: '#5f5f5f', 'panel-border': '#e5e5e5', 'textLink-foreground': '#005fb8', 'charts-orange': '#d18616' },
};
export type ThemeName = keyof typeof THEMES;
type Options = {
  html: (files: PageFiles) => string; name: string; theme?: ThemeName; width?: number; height?: number;
  answer?: (message: any) => unknown;   // what to send back, null for nothing
};

/** The editor writes its colours on <html> and its theme class on <body>. */
function paint({ colours, theme }: { colours: Record<string, string>; theme: string }) {
  const root = document.documentElement;
  root.style.setProperty('--vscode-font-family', 'sans-serif');
  for (const [name, colour] of Object.entries(colours)) root.style.setProperty(`--vscode-${name}`, colour);
  document.body.className = `vscode-${theme}`;
}

export async function openPage({ html, name, theme = 'dark', width = 1000, height = 700, answer = () => null }: Options) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const page: Page = await browser.newPage({ viewport: { width, height } });
  const sent: any[] = [], problems: string[] = [];
  page.on('console', (line) => { if (line.type() === 'error') problems.push(`console: ${line.text()}`); });
  page.on('pageerror', (error) => problems.push(`error: ${error.message}`));
  await page.exposeFunction('harnessBlocked', (what: string) => { problems.push(`blocked: ${what}`); });
  const send = (message: unknown) => page.evaluate((data) => window.postMessage(data, '*'), message);
  await page.exposeFunction('harnessSent', async (message: unknown) => {
    sent.push(message);
    const reply = answer(message);
    if (reply) await send(reply);
  });
  await page.addInitScript(() => {
    const host = window as any;
    document.addEventListener('securitypolicyviolation', (e) => host.harnessBlocked(`${e.violatedDirective} ${e.blockedURI}`));
    host.acquireVsCodeApi = () => ({ postMessage: (message: unknown) => { host.harnessSent(message); } });
  });
  const body = html({ script: `${ORIGIN}/${name}.js`, style: `${ORIGIN}/${name}.css`, source: ORIGIN, nonce: randomBytes(16).toString('hex') });
  await page.route('**/*', (route) => {
    const file = new URL(route.request().url()).pathname.slice(1);
    if (!file) return route.fulfill({ contentType: 'text/html', body });
    if (file === `${name}.js` || file === `${name}.css`) return route.fulfill({ contentType: file.endsWith('.js') ? 'text/javascript' : 'text/css', body: readFileSync(path.join(DIST, file)) });
    problems.push(`asked for: ${route.request().url()}`);
    return route.abort();
  });
  const setTheme = (to: ThemeName) => page.evaluate(paint, { colours: THEMES[to], theme: to });
  await page.goto(`${ORIGIN}/`);
  await setTheme(theme);
  return { page, sent, problems, send, theme: setTheme, close: () => browser.close() };
}
