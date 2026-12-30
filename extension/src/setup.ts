// First run, the plugin question, the walkthrough's checks and "Check my setup".
import * as vscode from 'vscode';
import type { ChatService } from './chat-api';
import { PLUGIN_COMMAND } from './claude-args';
import { findProgram, pluginInstalled, run, signedIn } from './claude';
import { requireTrust } from './trust';

const WALKTHROUGH = 'luutuankiet.teach-ide#setup';
const MANUAL_INSTALL = `claude ${PLUGIN_COMMAND.join(' ')}`;
const setKey = (key: string, value: boolean) => vscode.commands.executeCommand('setContext', `teachIde.${key}`, value);

interface Status { claude: string | null; version: string; problem: string; signedIn: boolean; plugin: boolean; node: string | null; tmux: string | null }

export class Setup {
  constructor(private readonly context: vscode.ExtensionContext, private readonly chats: ChatService, private readonly exerciseCount: () => number) {}

  /** Shows both panels on the very first start. After that the person's layout is theirs. */
  async firstRun(): Promise<void> {
    const { globalState } = this.context;
    if (!globalState.get('shownOnce')) {
      await globalState.update('shownOnce', true);
      await vscode.commands.executeCommand('workbench.view.extension.teachIde');
      await this.openWalkthrough();
      await this.chats.focus();
    }
    if (vscode.workspace.isTrusted) await this.startupCheck();
    else this.context.subscriptions.push(vscode.workspace.onDidGrantWorkspaceTrust(() => void this.startupCheck()));
  }

  private async startupCheck(): Promise<void> {
    const { globalState } = this.context;
    if (globalState.get('setupDone')) return;
    const status = await this.look();
    if (!status.claude || !status.signedIn || status.plugin || globalState.get('pluginAsked')) return;
    await globalState.update('pluginAsked', true);
    // At the top of the window: a notification would cover the input line of the chat pane.
    // "Not now" comes first, so a stray Enter installs nothing.
    const answer = await vscode.window.showQuickPick([
      { label: 'Not now', detail: 'Chats in this pane already know how to teach.' },
      { label: 'Install', detail: `Use the skill in every terminal too. Runs: ${MANUAL_INSTALL}` },
    ], { title: 'Install the teach-ide plugin for Claude Code?', placeHolder: 'Asked once. You can also do it later from "Set up teach-ide".', ignoreFocusOut: true });
    if (answer?.label === 'Install') await this.installPlugin();
  }

  /** Runs every check and ticks the walkthrough steps. */
  private async look(fresh = false): Promise<Status> {
    const found = await this.chats.claude(fresh);
    const claude = 'path' in found ? found.path : null;
    const [isIn, plugin, node, tmux] = await Promise.all([claude ? signedIn(claude) : false, claude ? pluginInstalled(claude) : false, findProgram('node'), this.chats.tmux()]);
    await Promise.all([setKey('claudeReady', isIn), setKey('pluginInstalled', plugin), setKey('tmuxFound', !!tmux)]);
    if (isIn && plugin) await this.context.globalState.update('setupDone', true);
    return { claude, version: 'version' in found ? found.version : '', problem: 'problem' in found ? found.problem : '', signedIn: isIn, plugin, node, tmux };
  }

  openWalkthrough = () => vscode.commands.executeCommand('workbench.action.openWalkthrough', WALKTHROUGH, false);

  installPlugin = async (): Promise<void> => {
    if (!await requireTrust()) return;
    const found = await this.chats.claude(true);
    if ('problem' in found) return void vscode.window.showErrorMessage(found.problem);
    const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Installing the teach-ide plugin' }, () => run(found.path, PLUGIN_COMMAND, 120_000));
    const installed = await pluginInstalled(found.path);
    await setKey('pluginInstalled', installed);
    if (installed) return void vscode.window.showInformationMessage('The teach-ide plugin is installed. New Claude Code sessions in any terminal can use it.');
    const why = (result.err || result.out).trim().split('\n').at(-1)?.slice(0, 200);
    const answer = await vscode.window.showErrorMessage(`The plugin was not installed. ${why ?? ''} You can run this in a terminal: ${MANUAL_INSTALL}`, 'Copy command');
    if (answer) await vscode.env.clipboard.writeText(MANUAL_INSTALL);
  };

  check = async (): Promise<void> => {
    if (!await requireTrust()) return;
    const s = await vscode.window.withProgress({ location: vscode.ProgressLocation.Window, title: 'Checking your setup' }, () => this.look(true));
    type Item = vscode.QuickPickItem & { fix?: () => unknown };
    const item = (ok: boolean | 'optional', label: string, detail: string, fix?: () => unknown): Item =>
      ({ label: `$(${ok === true ? 'pass' : ok ? 'info' : 'warning'}) ${label}`, description: ok === true ? 'OK' : ok ? 'optional' : 'to do', detail, fix: ok === true ? undefined : fix });
    const terminal = (command: string) => () => {
      const opened = vscode.window.createTerminal('teach-ide setup');
      opened.show();
      opened.sendText(command, false); // the person presses Enter
    };
    const count = this.exerciseCount();
    const items: Item[] = [
      item(!!s.claude, 'Claude Code', s.claude ? `${s.version}, ${s.claude}` : s.problem, () => vscode.env.openExternal(vscode.Uri.parse('https://code.claude.com/docs/en/setup'))),
      item(s.signedIn, 'Signed in', s.signedIn ? 'Checks and chats use your own Claude account.' : s.claude ? 'Run claude in a terminal and sign in. Select this line to open one.' : 'Install Claude Code first.', s.claude ? terminal(`'${s.claude}'`) : undefined),
      item(s.plugin || 'optional', 'Claude Code plugin', s.plugin ? 'The teach-ide skill works in every terminal.' : 'Chats here already have it. Select this line to install it for every terminal.', this.installPlugin),
      item(true, 'Links and copying', `Work in the chat pane with no settings change. The helper runs with ${s.node ?? "the editor's own Node.js"}.`),
      item(s.tmux ? true : 'optional', 'tmux', s.tmux ? 'Chats keep running when you close the window.' : 'Without it, chats stop when you close the window, and you can resume them. Install tmux with your package manager.'),
      item(count > 0 || 'optional', 'Exercises', count ? `${count} found in this folder.` : 'None in this folder yet. Select this line to make one.', () => vscode.commands.executeCommand('teachIde.firstExercise')),
    ];
    const picked = await vscode.window.showQuickPick(items, { title: 'teach-ide: your setup', placeHolder: 'Select a line that is not OK to fix it', matchOnDetail: true });
    await picked?.fix?.();
  };
}
