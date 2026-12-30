// Shows the teach-ide side bar when an exercise opens. The rule for files not opened from the list is `opensPanel` in files.ts.
import * as vscode from 'vscode';
import { tabFile } from './check-button';
import { setting } from './claude';
import { exerciseOf } from './exercise-file';
import type { Exercise } from './exercises';
import { opensPanel } from './files';
import type { ExerciseTree } from './tree';

export class ShowPanel implements vscode.Disposable {
  private readonly shown = new Set<string>();
  /** Opened, and not yet in front: the editor reports that a moment later, as a change. */
  private readonly waiting = new Set<vscode.Tab>();
  private readonly parts: vscode.Disposable;
  private readonly tree: ExerciseTree;
  private readonly view: vscode.TreeView<unknown>;
  private readonly isVisible: () => boolean;
  constructor(tree: ExerciseTree, view: vscode.TreeView<unknown>, isVisible: () => boolean) {
    this.tree = tree; this.view = view; this.isVisible = isVisible;
    this.parts = vscode.Disposable.from(
      vscode.window.tabGroups.onDidChangeTabs(({ opened, changed, closed }) => {
        const previewsOn = vscode.workspace.getConfiguration('workbench.editor').get('enablePreview', true);
        for (const tab of closed) this.waiting.delete(tab);
        for (const tab of opened) this.waiting.add(tab);
        for (const tab of new Set([...opened, ...changed])) {
          if (!tab.isActive || !this.waiting.delete(tab)) continue;
          const exercise = this.of(tabFile(tab));
          if (exercise && opensPanel(tab, previewsOn, this.shown.has(exercise.dir))) void this.show(exercise);
        }
      }),
      // Explorer opens a file it makes as a kept tab: that person is working in Explorer.
      vscode.workspace.onWillCreateFiles(({ files }) => { for (const file of files) this.arrived(this.of(file.fsPath)?.dir); }),
    );
  }
  private of(file?: string): Exercise | undefined { return file ? exerciseOf(file, this.tree.exercises) : undefined; }
  arrived(dir?: string): void { if (dir) this.shown.add(dir); }

  /** Shows the side bar on this exercise. The keyboard stays where it is. */
  async show({ dir }: Exercise): Promise<void> {
    this.shown.add(dir);
    const exercise = this.tree.exercises.find((e) => e.dir === dir);
    if (!exercise || this.isVisible() || !setting<boolean>('showPanel')) return;
    await this.view.reveal(exercise, { select: false, focus: false }).then(undefined, () => {}); // the list was drawn again meanwhile
  }
  dispose(): void { this.parts.dispose(); }
}
