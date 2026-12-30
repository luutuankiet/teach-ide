import os from 'node:os';
import path from 'node:path';
import * as vscode from 'vscode';
import { Chats } from './chats';
import { parseDecoded } from './links';
import { loadMarks } from './marks';
import { openFile, Pane } from './pane';
import { registerExercises } from './register-exercises';

export function activate(context: vscode.ExtensionContext) {
  loadMarks(context.globalState);
  const chats = new Chats(context);
  const pane = chats.screen = new Pane(context, chats);

  const newChat = async () => {
    const folders = vscode.workspace.workspaceFolders ?? [];
    const folder = folders.length > 1 ? await vscode.window.showWorkspaceFolderPick({ placeHolder: 'Folder for the chat' }) : folders[0];
    if (folders.length > 1 && !folder) return;
    const cwd = folder?.uri.scheme === 'file' ? folder.uri.fsPath : os.homedir();
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    await chats.start({ kind: 'general', cwd, title: `${path.basename(cwd)} ${time}` });
  };
  // Another window, or claude itself, can end a chat that this pane is not showing.
  const timer = setInterval(() => { if (vscode.window.state.focused && chats.list().some((c) => c.place === 'tmux')) void chats.refresh(); }, 5000);

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('teachIde.chat', pane, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.window.registerUriHandler({
      async handleUri(uri) {
        const link = uri.path === '/open' && parseDecoded(uri.query);
        if (link) await openFile(link);
      },
    }),
    vscode.commands.registerCommand('teachIde.newChat', newChat),
    vscode.commands.registerCommand('teachIde.tryPane', () => chats.showSample()),
    vscode.workspace.onDidGrantWorkspaceTrust(() => chats.refresh()),
    { dispose: () => clearInterval(timer) },
  );
  void chats.refresh();
  // Not awaited: the first run opens the chat view, and the editor only builds that view once activation is over.
  void Promise.resolve(registerExercises(context, chats)).catch((e) => vscode.window.showErrorMessage(`teach-ide: ${String(e)}`));
}
