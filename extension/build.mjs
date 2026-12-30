// Bundles the extension and the web pages, and copies the Claude Code plugin in.
import { build } from 'esbuild';
import { svelte } from './svelte-build.mjs';
import { cpSync, existsSync, rmSync, copyFileSync } from 'node:fs';

const plugin = process.env.TEACH_IDE_PLUGIN_SRC || '../plugin';
rmSync('dist', { recursive: true, force: true });
const common = { bundle: true, minify: true, logLevel: 'info' };
await build({ ...common, entryPoints: ['src/extension.ts'], outfile: 'dist/extension.js', platform: 'node', format: 'cjs', target: 'node20', external: ['vscode'] });
await build({ ...common, entryPoints: ['src/home/worker.ts'], outfile: 'dist/home-worker.js', platform: 'node', format: 'cjs', target: 'node20' });
await build({ ...common, entryPoints: ['webview/pane.ts', 'webview/result.ts', 'webview/help.ts'], outdir: 'dist', platform: 'browser', format: 'iife', target: 'es2022' });
await build({ ...common, entryPoints: ['webview/home.ts'], outdir: 'dist', platform: 'browser', format: 'iife', target: 'es2022', conditions: ['browser', 'svelte'], plugins: [svelte()] });
copyFileSync('node_modules/@xterm/xterm/css/xterm.css', 'dist/xterm.css');
copyFileSync('webview/pane.css', 'dist/pane.css');
copyFileSync('webview/result.css', 'dist/result.css');
copyFileSync('webview/help.css', 'dist/help.css');
copyFileSync('../LICENSE', 'LICENSE');
if (!existsSync(`${plugin}/.claude-plugin/plugin.json`)) throw new Error(`no plugin at ${plugin}`);
const isTest = /[\\/]tests$|\.test\.mjs$/;
cpSync(plugin, 'dist/plugin', { recursive: true, filter: (file) => !isTest.test(file) });
