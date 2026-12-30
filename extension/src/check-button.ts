// The Check solution button: text in the editor title bar, and an item at the bottom right.
import * as vscode from 'vscode';
import { buttonState, exerciseOf, type ButtonState } from './exercise-file';
import type { ExerciseTree } from './tree';

const ITEM: Record<ButtonState, { text: string; command?: string }> = {
  ready: { text: '$(check) Check solution', command: 'teachIde.checkFile' },
  again: { text: '$(refresh) Check again', command: 'teachIde.checkFile' },
  checking: { text: '$(loading~spin) Checking...' },
};

/** The file a tab shows. A README opened as a preview is a custom editor, so it has no text editor. */
export function tabFile(tab?: vscode.Tab): string | undefined {
  const input = tab?.input;
  const uri = input instanceof vscode.TabInputText || input instanceof vscode.TabInputCustom ? input.uri : undefined;
  return uri?.scheme === 'file' ? uri.fsPath : undefined;
}
export const activeFile = () => tabFile(vscode.window.tabGroups.activeTabGroup.activeTab);

export function checkButton(tree: ExerciseTree): vscode.Disposable {
  // On the right a lower priority is further right.
  const item = vscode.window.createStatusBarItem('teachIde.check', vscode.StatusBarAlignment.Right, -10_000);
  item.name = 'teach-ide: Check solution';
  item.color = new vscode.ThemeColor('testing.iconPassed');
  // Left of it, a way to the help page that is always in sight while an exercise is open.
  const help = vscode.window.createStatusBarItem('teachIde.help', vscode.StatusBarAlignment.Right, -9_999);
  help.name = 'teach-ide: How exercises work';
  help.text = '$(question) Stuck?';
  help.tooltip = 'How exercises work';
  help.command = 'teachIde.help';
  let sent = '';

  const update = () => {
    const stateOf = (file?: string) => {
      const exercise = file && exerciseOf(file, tree.exercises);
      return exercise ? buttonState(exercise, tree.isChecking(exercise.dir)) : undefined;
    };
    // The title bar of every split asks about its own file, so each state gets the list of its files.
    const files: Record<ButtonState, string[]> = { ready: [], again: [], checking: [] };
    for (const tab of vscode.window.tabGroups.all.flatMap((group) => group.tabs)) {
      const file = tabFile(tab);
      const state = stateOf(file);
      if (file && state) files[state].push(file);
    }
    if (JSON.stringify(files) !== sent) {
      sent = JSON.stringify(files);
      for (const [state, list] of Object.entries(files)) void vscode.commands.executeCommand('setContext', `teachIde.files.${state}`, list);
    }
    const state = stateOf(activeFile());
    if (!state) { help.hide(); return item.hide(); }
    help.show();
    item.text = ITEM[state].text;
    item.command = ITEM[state].command;
    item.show();
  };
  update();
  return vscode.Disposable.from(item, help, tree.onDidChangeTreeData(update), vscode.window.tabGroups.onDidChangeTabs(update), vscode.window.tabGroups.onDidChangeTabGroups(update));
}
