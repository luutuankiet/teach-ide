// The Files view under the exercise list: the current exercise's folder, without its solution and grading records.
import { existsSync } from 'node:fs';
import path from 'node:path';
import * as vscode from 'vscode';
import { activeFile, tabFile } from './check-button';
import type { Exercise } from './exercises';
import { currentExercise, isShown, listing, nameProblem, type Entry } from './files';
import { NewFolders } from './new-folders';
import type { ExerciseTree } from './tree';

const REDRAW_DELAY = 200;

export class FilesView implements vscode.TreeDataProvider<Entry>, vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private readonly tree: ExerciseTree;
  private readonly view: vscode.TreeView<Entry>;
  private readonly parts: vscode.Disposable;
  private current?: Exercise;
  private watcher?: NewFolders;
  private timer?: NodeJS.Timeout;
  /** What each folder last listed, so that saving a file does not redraw the view. */
  private readonly listed = new Map<string, string>();
  private readonly touched = new Set<string>();

  constructor(tree: ExerciseTree) {
    this.tree = tree;
    this.view = vscode.window.createTreeView('teachIde.files', { treeDataProvider: this, showCollapseAll: true });
    const follow = () => this.follow();
    const command = (id: string, run: (entry?: Entry) => Promise<unknown>) => vscode.commands.registerCommand(id, async (given?: Entry) => {
      try { await run(given?.path ? given : undefined); } catch (error) { void vscode.window.showErrorMessage((error as Error).message); }
    });
    this.parts = vscode.Disposable.from(this.view, this.changed, tree.onDidChangeTreeData(follow), vscode.window.tabGroups.onDidChangeTabs(follow), vscode.window.tabGroups.onDidChangeTabGroups(follow),
      command('teachIde.files.newFile', (entry) => this.create(false, entry)),
      command('teachIde.files.newFolder', (entry) => this.create(true, entry)),
      command('teachIde.files.rename', (entry) => this.rename(entry)),
      command('teachIde.files.delete', (entry) => this.remove(entry)),
      command('teachIde.files.refresh', async () => this.watch()));
    follow();
  }
  get visible(): boolean { return this.view.visible; }

  private follow(): void {
    const open = vscode.window.tabGroups.all.flatMap((group) => group.tabs).map(tabFile).filter((file) => file !== undefined);
    const folders = (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);
    const now = currentExercise(this.tree.exercises, { front: activeFile(), open, folders, last: this.current?.dir });
    if (now?.dir === this.current?.dir) return;
    this.current = now;
    this.view.title = now ? `Files: ${now.name}` : 'Files';
    void vscode.commands.executeCommand('setContext', 'teachIde.hasFiles', !!now);
    this.watch();
  }

  private watch(): void {
    this.watcher?.dispose();
    this.listed.clear();
    const dir = this.current?.dir;
    if (dir) {
      this.watcher = new NewFolders((file) => {
        if (!isShown(file, dir)) return;
        this.touched.add(path.dirname(file));
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.redraw(), REDRAW_DELAY);
      });
      this.watcher.follow(dir);
    }
    this.changed.fire();
  }

  private async redraw(): Promise<void> {
    const folders = [...this.touched].filter((dir) => this.listed.has(dir));
    this.touched.clear();
    const before = folders.map((dir) => this.listed.get(dir));
    const now = await Promise.all(folders.map(async (dir) => JSON.stringify(await this.read(dir))));
    if (now.some((list, n) => list !== before[n])) this.changed.fire();
  }

  private async read(dir: string): Promise<Entry[]> {
    const found = await vscode.workspace.fs.readDirectory(vscode.Uri.file(dir)).then((all) => all, () => []);
    return listing(dir, found.map(([name, type]) => ({ name, folder: !!(type & vscode.FileType.Directory) })));
  }
  async getChildren(entry?: Entry): Promise<Entry[]> {
    const dir = entry?.path ?? this.current?.dir;
    if (!dir) return [];
    const list = await this.read(dir);
    this.listed.set(dir, JSON.stringify(list));
    return list;
  }
  getTreeItem({ path: file, folder }: Entry): vscode.TreeItem {
    const uri = vscode.Uri.file(file);
    const item = new vscode.TreeItem(uri, folder ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None);
    item.id = file;
    item.contextValue = folder ? 'folder' : 'file';
    // The editor treats this command as its own Explorer does: one click previews, a double click keeps the tab.
    if (!folder) item.command = { command: 'vscode.open', title: 'Open', arguments: [uri] };
    return item;
  }

  private async create(folder: boolean, given?: Entry): Promise<void> {
    const root = this.current?.dir;
    if (!root) return;
    const at = given ?? this.view.selection.find((entry) => isShown(entry.path, root) && existsSync(entry.path));
    const dir = !at ? root : at.folder ? at.path : path.dirname(at.path);
    const name = await vscode.window.showInputBox({
      title: folder ? 'New Folder' : 'New File', prompt: `In ${path.relative(path.dirname(root), dir)}`, placeHolder: 'Name',
      validateInput: (text) => nameProblem(text, existsSync(path.join(dir, text))),
    });
    if (!name) return;
    const uri = vscode.Uri.file(path.join(dir, name));
    if (folder) return vscode.workspace.fs.createDirectory(uri);
    await vscode.workspace.fs.writeFile(uri, new Uint8Array());
    await vscode.window.showTextDocument(uri, { preview: false });
  }

  private async rename(entry?: Entry): Promise<void> {
    if (!entry) return;
    const [dir, old] = [path.dirname(entry.path), path.basename(entry.path)];
    const stem = entry.folder ? old.length : old.length - path.extname(old).length;
    const name = await vscode.window.showInputBox({ title: `Rename ${old}`, value: old, valueSelection: [0, stem], validateInput: (text) => (text === old ? undefined : nameProblem(text, existsSync(path.join(dir, text)), true)) });
    if (!name || name === old) return;
    const edit = new vscode.WorkspaceEdit(); // unlike a plain file move, this takes open tabs along
    edit.renameFile(vscode.Uri.file(entry.path), vscode.Uri.file(path.join(dir, name)));
    if (!await vscode.workspace.applyEdit(edit)) throw new Error(`${old} could not be renamed.`);
  }

  private async remove(entry?: Entry): Promise<void> {
    if (!entry) return;
    const [uri, name] = [vscode.Uri.file(entry.path), path.basename(entry.path)];
    const what = `Are you sure you want to delete '${name}'${entry.folder ? ' and its contents' : ''}?`;
    const ask = vscode.workspace.getConfiguration('explorer').get('confirmDelete', true);
    if (ask && !await vscode.window.showWarningMessage(what, { modal: true, detail: 'You can restore it from the Trash.' }, 'Move to Trash')) return;
    try { await vscode.workspace.fs.delete(uri, { recursive: true, useTrash: true }); } catch {
      if (await vscode.window.showWarningMessage(`'${name}' could not be moved to the Trash. Delete it permanently?`, { modal: true, detail: 'This cannot be undone.' }, 'Delete Permanently')) await vscode.workspace.fs.delete(uri, { recursive: true });
    }
  }

  dispose(): void { clearTimeout(this.timer); this.watcher?.dispose(); this.parts.dispose(); }
}
