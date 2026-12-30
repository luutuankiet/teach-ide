// Saves a picture of the packaged extension in a real editor with an empty profile. Run `npm run package` first; needs xvfb.
// Usage: npm run ui:shot -- <editor folder> <picture.png> [folder to open] ["teach-ide: Command Title"]
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openEditor } from './editor.ts';

const [app, picture, folder, command] = process.argv.slice(2);
const vsix = path.join(import.meta.dirname, '../teach-ide.vsix');
if (!app || !picture || !existsSync(vsix)) {
  console.error('Usage: npm run ui:shot -- <editor folder> <picture.png> [folder to open] ["Command Title"]\nRun npm run package first.');
  process.exit(1);
}

// A short path: the editor's own socket files have a length limit.
const dir = mkdtempSync(path.join(os.tmpdir(), 'shot-'));
const workspace = folder ? path.resolve(folder) : path.join(dir, 'empty');
mkdirSync(workspace, { recursive: true });
mkdirSync(path.dirname(path.resolve(picture)), { recursive: true });
const settings = { 'security.workspace.trust.enabled': false, 'chat.disableAIFeatures': true };

try {
  const editor = await openEditor({ app: path.resolve(app), vsix, dir, workspace, settings, scale: 2 });
  try {
    if (command) await editor.command(command);
    await editor.page.waitForTimeout(3000);
    await editor.shot(path.resolve(picture));
    console.log(`Saved ${picture}. Open it and look at it.`);
  } finally { await editor.close(); }
} finally { rmSync(dir, { recursive: true, force: true }); }
