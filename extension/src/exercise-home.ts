// The shared exercise folder: watching it and its setting, and choosing another one.
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as vscode from 'vscode';
import { NewFolders } from './new-folders';
// @ts-ignore: plain JS shared with the plugin
import { DEFAULT_HOME, HOME_KEY, SET, checkHome, homeFolder, ignoredFolders, readSettings, realish, saveHome, settingsFile } from '../../plugin/skills/teach-ide/scripts/exercise-place.mjs';

const CHOOSE = 'Choose Exercise Folder';
const short = (dir: string) => (dir.startsWith(os.homedir() + path.sep) ? `~${dir.slice(os.homedir().length)}` : dir);
const listen = (watcher: vscode.FileSystemWatcher, changed: (uri: vscode.Uri) => void, existence = changed) =>
  vscode.Disposable.from(watcher, watcher.onDidCreate(existence), watcher.onDidDelete(existence), watcher.onDidChange(changed));

/** The folder for a new exercise when no folder is open, made if needed. Undefined when it cannot be used; the person is told. */
export async function sharedFolder(): Promise<string | undefined> {
  const { settings } = readSettings();
  let { home, error } = checkHome(settings[HOME_KEY], settings);
  if (!homeFolder(settings)) error = 'this practice space has none. Open a folder first';
  if (!error) try { mkdirSync(home, { recursive: true }); return home; } catch (e) { error = (e as Error).message; }
  if (await vscode.window.showErrorMessage(`The shared exercise folder cannot be used: ${error}.`, CHOOSE)) await vscode.commands.executeCommand('teachIde.chooseFolder');
}

/** `onFile` gets each change in the shared folder, `onMoved` runs when the folder or the ignored folders change. */
export function exerciseHome(onFile: (uri: vscode.Uri) => void, onMoved: () => void): vscode.Disposable {
  const state = () => { const { settings } = readSettings(); return JSON.stringify([homeFolder(settings), ignoredFolders(settings)]); };
  let known = '';
  let shared: vscode.Disposable | undefined;

  const follow = () => {
    const now = state();
    if (now === known) return false;
    known = now;
    shared?.dispose();
    const home: string | null = homeFolder();
    // A new project folder is reported once, by its own name, so any new or removed path counts.
    const inSet = (uri: vscode.Uri) => { if (uri.path.includes(`/${SET}/`)) onFile(uri); };
    const folders = new NewFolders((file) => inSet(vscode.Uri.file(file)));
    shared = home ? vscode.Disposable.from(folders, listen(vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(home), '**')),
      inSet, (uri) => { folders.follow(uri.fsPath); onFile(uri); })) : undefined;
    return true;
  };
  const settingChanged = () => { if (follow()) onMoved(); };
  // The settings file may be a link: then the file it leads to is the one that changes.
  const settings = [...new Set<string>([settingsFile(), realish(settingsFile())])].map((file) =>
    listen(vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(path.dirname(file)), path.basename(file))), settingChanged));
  follow();

  async function choose(): Promise<void> {
    const { settings: saved } = readSettings();
    const now: string | null = homeFolder(saved);
    if (!now) return void vscode.window.showInformationMessage('This practice space keeps its exercises inside itself, so there is no shared folder to choose.');
    const wrong: string | null = checkHome(saved[HOME_KEY], saved).error;
    const pick = { label: '$(folder-opened) Choose a folder...', description: '' };
    const byDefault = { label: '$(discard) Use the default folder', description: DEFAULT_HOME };
    const answer = await vscode.window.showQuickPick([pick, byDefault], { title: CHOOSE, placeHolder: wrong ? `The folder in the settings cannot be used: ${wrong}` : `New exercises go to ${short(now)}` });
    if (!answer) return;
    let value: string = DEFAULT_HOME;
    if (answer === pick) {
      const [folder] = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, title: CHOOSE, openLabel: 'Use this folder' }) ?? [];
      if (!folder) return;
      value = folder.fsPath;
    }
    const again = 'Choose another folder';
    const { error, warning } = checkHome(value, saved);
    if (warning) {
      const go = await vscode.window.showWarningMessage(`Use ${value}? Note: ${warning}.`, { modal: true }, 'Use it', again);
      if (go === again) return choose();
      if (!go) return;
    }
    try {
      if (error) throw new Error(error);
      saveHome(value);
    } catch (e) {
      if (await vscode.window.showErrorMessage(`The exercise folder was not changed: ${(e as Error).message}.`, again)) await choose();
      return;
    }
    settingChanged();
    const next: string = homeFolder()!;
    void vscode.window.showInformationMessage(next === now ? `New exercises go to ${short(next)}, as before.` : `New exercises go to ${short(next)}. The ones in ${short(now)} stay there; choose that folder again to list them.`);
  }

  return vscode.Disposable.from(...settings, { dispose: () => shared?.dispose() }, vscode.commands.registerCommand('teachIde.chooseFolder', choose));
}
