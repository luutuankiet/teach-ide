// Watches the files behind the exercise home: the learner's small files, and the records in each known exercise.
import path from 'node:path';
import * as vscode from 'vscode';
import type { HomeData } from './data';
// @ts-ignore: plain JS shared with the plugin
import { configHome } from '../../../plugin/skills/teach-ide/scripts/learner-core.mjs';

export class HomeWatch implements vscode.Disposable {
  private readonly watchers = new Map<string, vscode.Disposable>();
  private readonly changed: () => void;
  constructor(changed: () => void) {
    this.changed = changed;
    for (const name of ['map', 'roadmaps', 'exercises']) this.add(path.join(configHome(), name), '*');
  }

  /** Follows the exercises in `data`: one watcher per set of topic folders, as there can be a thousand exercises. */
  follow({ exercises }: HomeData): void {
    for (const set of new Set(exercises.map((e) => path.dirname(e.topicPath)))) this.add(set, '*/*/.grade/*');
  }

  private add(folder: string, files: string): void {
    if (this.watchers.has(folder)) return;
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(folder), files));
    this.watchers.set(folder, vscode.Disposable.from(watcher, watcher.onDidCreate(this.changed), watcher.onDidChange(this.changed), watcher.onDidDelete(this.changed)));
  }
  dispose(): void { for (const watcher of this.watchers.values()) watcher.dispose(); this.watchers.clear(); }
}
