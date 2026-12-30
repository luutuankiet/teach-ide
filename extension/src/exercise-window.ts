// An exercise gets the window to itself: a click reopens the window on the exercise's folder, and Back returns.
import { realpathSync, statSync } from 'node:fs';
import * as vscode from 'vscode';
import { readArrival, type Arrival, type Origin } from './arrival';
import type { ChatService } from './chat-api';
import { setting } from './claude';
import type { Exercise } from './exercises';
import { busy } from './processes';

const NOTE = 'arrival';
const FROM = 'cameFrom';
const real = (dir: string) => { try { return realpathSync(dir); } catch { return dir; } };
const some = (count: number, one: string, more: string) => (count === 1 ? one : `${count} ${more}`);
const dirtyTabs = () => vscode.window.tabGroups.all.flatMap((group) => group.tabs).filter((tab) => tab.isDirty);

const WELCOME_WAIT = 10_000;
/** The editor's own Welcome page or walkthrough. Its tab has no input an extension can read, so the name decides. */
const isWelcome = (tab: vscode.Tab) => tab.input === undefined && !tab.isPinned && /^(Welcome$|Walkthrough: )/.test(tab.label);

/** Closes the Welcome tab the editor opens by itself in a new window, before or after the exercise. Once, and only for a few seconds. */
export function closeWelcome(): vscode.Disposable {
  let closing = false;
  const look = async () => {
    const tab = vscode.window.tabGroups.all.flatMap((group) => group.tabs).find(isWelcome);
    if (!tab || closing) return;
    closing = true;
    if (await vscode.window.tabGroups.close(tab, true).then((closed) => closed, () => false)) watch.dispose();
    closing = false;
  };
  const watch = vscode.window.tabGroups.onDidChangeTabs(() => void look());
  const timer = setTimeout(() => watch.dispose(), WELCOME_WAIT);
  void look();
  return { dispose: () => { clearTimeout(timer); watch.dispose(); } };
}

export class ExerciseWindow {
  private readonly context: vscode.ExtensionContext;
  private readonly chats: ChatService;
  private readonly isChecking: () => boolean;
  constructor(context: vscode.ExtensionContext, chats: ChatService, isChecking: () => boolean) { this.context = context; this.chats = chats; this.isChecking = isChecking; }

  /** The place this exercise window was opened from, if it was opened from the list. */
  get cameFrom(): Origin | undefined { return this.context.workspaceState.get<Origin>(FROM); }

  /** Reads the note once. True when this window was opened for an exercise a moment ago. */
  async arrive(): Promise<boolean> {
    const note = this.context.globalState.get<Arrival>(NOTE);
    const { mine, over } = readArrival(note, vscode.workspace.workspaceFolders?.[0]?.uri.toString());
    if (over) await this.context.globalState.update(NOTE, undefined);
    if (mine) await this.context.workspaceState.update(FROM, note!.from);
    await vscode.commands.executeCommand('setContext', 'teachIde.canGoBack', !!this.cameFrom);
    return mine;
  }

  /** Reopens the window on the exercise's folder. 'here': open the file in this window, nothing was reopened. */
  async open({ dir, name }: Exercise): Promise<'here' | 'left' | 'cancelled'> {
    const folders = vscode.workspace.workspaceFolders ?? [];
    const file = vscode.workspace.workspaceFile;
    if (!setting<boolean>('reopenWindow') || folders.some((f) => real(f.uri.fsPath) === real(dir))) return 'here';
    if (file?.scheme === 'untitled') return 'here'; // leaving a set of folders that was never saved would lose it
    const answer = await this.mayLeave(`Open ${name} in its own folder?`, 'Open', 'Open in This Window');
    if (answer !== 'go') return answer === 'stay' ? 'here' : 'cancelled';
    // From one exercise to the next, Back still leads to the project.
    const from = this.cameFrom ?? { uri: (file ?? folders[0]?.uri)?.toString() ?? null, folders: folders.map((f) => f.uri.fsPath) };
    // Over Remote-SSH the open folder's address names the machine; with() keeps that part.
    const folder = folders[0]?.uri.with({ path: vscode.Uri.file(dir).path }) ?? vscode.Uri.file(dir);
    await this.context.globalState.update(NOTE, { folder: folder.toString(), from, at: Date.now() } satisfies Arrival);
    await vscode.commands.executeCommand('vscode.openFolder', folder, { forceReuseWindow: true });
    return 'left';
  }

  async back(): Promise<void> {
    const from = this.cameFrom;
    if (!from) return;
    const target = from.uri ? vscode.Uri.parse(from.uri) : null;
    if (target?.scheme === 'file' && !statSync(target.fsPath, { throwIfNoEntry: false })) {
      return void vscode.window.showErrorMessage(`The project you came from is no longer there: ${target.fsPath}`);
    }
    if (await this.mayLeave('Go back to your project?', 'Go Back') !== 'go') return;
    if (target) await vscode.commands.executeCommand('vscode.openFolder', target, { forceReuseWindow: true });
    else await vscode.commands.executeCommand('workbench.action.closeFolder');
  }

  /** Asks only when leaving would lose something: unsaved files, running programs, chats without tmux, a check. */
  private async mayLeave(title: string, go: string, stay?: string): Promise<'go' | 'stay' | 'cancelled'> {
    const autoSave = vscode.workspace.getConfiguration('files').get('autoSave') !== 'off';
    if (autoSave && dirtyTabs().length) await vscode.workspace.saveAll(false);
    const unsaved = dirtyTabs().length;

    const pids = await Promise.all(vscode.window.terminals.filter((t) => !t.exitStatus).map((t) => t.processId));
    const programs = (await busy(pids.filter((pid) => pid !== undefined))).length;
    const talks = this.chats.list().filter((c) => c.state === 'running' && c.place === 'pane').length;
    const stops = [
      programs && some(programs, 'A program in a terminal will stop.', 'terminals are running a program, which will stop.'),
      talks && `${some(talks, 'A chat will stop.', 'chats will stop.')} You can resume it from the chat list.`,
      this.isChecking() && 'The running check will be cancelled.',
    ];
    const detail = [unsaved && some(unsaved, 'A file has unsaved changes.', 'files have unsaved changes.'), ...stops].filter(Boolean).join('\n');
    if (!detail) return 'go';

    const yes = unsaved ? `Save All and ${go}` : go;
    const answer = await vscode.window.showWarningMessage(title, { modal: true, detail: `This reopens the window.\n${detail}` }, yes, ...(stay ? [stay] : []));
    if (answer !== yes) return answer ? 'stay' : 'cancelled';
    if (unsaved && (!await vscode.workspace.saveAll(true) || dirtyTabs().length)) {
      void vscode.window.showWarningMessage('Some files could not be saved, so the window stays as it is.');
      return 'cancelled';
    }
    return 'go';
  }
}
