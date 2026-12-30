import * as vscode from 'vscode';

/** True when this folder is trusted. Otherwise says so and offers the editor's own trust page. */
export async function requireTrust(): Promise<boolean> {
  if (vscode.workspace.isTrusted) return true;
  const answer = await vscode.window.showWarningMessage('teach-ide starts programs only in a folder you trust.', 'Manage trust');
  if (answer) await vscode.commands.executeCommand('workbench.trust.manage');
  return false;
}
