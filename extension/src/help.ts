// Opens the page "How exercises work" in one tab, and does what its buttons ask for.
import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import { helpPage, isHelpCommand, NEEDS_EXERCISE, PHRASES } from './help-page';

export function registerHelp(context: vscode.ExtensionContext, hasExercises: () => boolean): vscode.Disposable {
  const root = vscode.Uri.joinPath(context.extensionUri, 'dist');
  let panel: vscode.WebviewPanel | undefined;

  async function onMessage(message: { copy?: unknown; command?: unknown }): Promise<void> {
    const phrase = PHRASES[message.copy as number];
    if (phrase) {
      await vscode.env.clipboard.writeText(phrase.say);
      return void panel?.webview.postMessage({ copied: message.copy });
    }
    if (!isHelpCommand(message.command)) return;
    if (NEEDS_EXERCISE.includes(message.command) && !hasExercises()) {
      const make = 'Make an exercise';
      if (await vscode.window.showInformationMessage('There are no exercises in the list yet.', make) !== make) return;
      return void vscode.commands.executeCommand('teachIde.firstExercise');
    }
    await vscode.commands.executeCommand(message.command);
  }

  const open = () => {
    if (panel) return panel.reveal();
    panel = vscode.window.createWebviewPanel('teachIde.help', 'How exercises work', vscode.ViewColumn.Active, { enableScripts: true, localResourceRoots: [root], retainContextWhenHidden: true });
    panel.onDidDispose(() => { panel = undefined; });
    panel.webview.onDidReceiveMessage(onMessage);
    const at = (name: string) => String(panel!.webview.asWebviewUri(vscode.Uri.joinPath(root, name)));
    panel.webview.html = helpPage({ script: at('help.js'), style: at('help.css'), source: panel.webview.cspSource, nonce: randomBytes(16).toString('hex') });
  };
  return vscode.Disposable.from(vscode.commands.registerCommand('teachIde.help', open), { dispose: () => panel?.dispose() });
}
