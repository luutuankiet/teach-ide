// The two lists on the left: exercises by topic folder, and roadmaps.
import path from 'node:path';
import * as vscode from 'vscode';
import { backLabel, type Origin } from './arrival';
import { readRoadmaps, type Exercise } from './exercises';
import { listExercises } from './shared-exercises';

const icon = (id: string, color?: string) => new vscode.ThemeIcon(id, color ? new vscode.ThemeColor(color) : undefined);
const STATUS = {
  new: { text: 'not started', icon: icon('circle-large-outline') },
  attempted: { text: 'almost there', icon: icon('circle-large-filled', 'charts.yellow') },
  done: { text: 'passed', icon: icon('pass-filled', 'testing.iconPassed') },
};
const ROADMAP_ICON: Record<string, vscode.ThemeIcon> = { done: STATUS.done.icon, learning: STATUS.attempted.icon, skip: icon('circle-slash') };

interface Topic { topicDir: string; exercises: Exercise[] }
type Back = { back: Origin };
type Node = Back | Topic | Exercise;

export class ExerciseTree implements vscode.TreeDataProvider<Node> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private topics: Topic[] = [];
  private loading: Promise<void> | null = null;
  private loaded = false;
  private again: 'no' | 'yes' | 'fresh' = 'no';
  private readonly checking = new Set<string>();
  private readonly cameFrom: () => Origin | undefined;
  /** `cameFrom`: what was open before the window moved to an exercise. The first row leads back there. */
  constructor(cameFrom: () => Origin | undefined = () => undefined) { this.cameFrom = cameFrom; }

  /** Reads the folders again. Calls that arrive while one runs are joined into one more run. */
  refresh(fresh = false): Promise<void> {
    if (this.loading) {
      if (this.again !== 'fresh') this.again = fresh ? 'fresh' : 'yes';
      return this.loading;
    }
    this.loading = (async () => {
      let lookAgain = fresh;
      do {
        this.again = 'no';
        await this.load(lookAgain);
        lookAgain = (this.again as string) === 'fresh';
      } while ((this.again as string) !== 'no');
    })().finally(() => {
      this.loading = null;
      if (!this.loaded) { this.loaded = true; this.changed.fire(); } // reading failed: the way back still shows
    });
    return this.loading;
  }

  private async load(fresh: boolean): Promise<void> {
    const folders = (vscode.workspace.workspaceFolders ?? []).filter((f) => f.uri.scheme === 'file').map((f) => f.uri.fsPath);
    const topics = new Map<string, Topic>();
    for (const exercise of await listExercises(folders, fresh, this.cameFrom()?.folders)) {
      const topic = topics.get(exercise.topicDir) ?? { topicDir: exercise.topicDir, exercises: [] };
      topic.exercises.push(exercise);
      topics.set(exercise.topicDir, topic);
    }
    // Only a real change redraws: while the editor redraws, a click on a row's button arrives without its exercise.
    const now = [...topics.values()];
    if (this.loaded && JSON.stringify(now) === JSON.stringify(this.topics)) return;
    this.loaded = true;
    this.topics = now;
    this.changed.fire();
  }

  get exercises(): Exercise[] { return this.topics.flatMap((t) => t.exercises); }
  isChecking(dir: string): boolean { return this.checking.has(dir); }
  setChecking(dir: string, on: boolean): void {
    if (on) this.checking.add(dir); else this.checking.delete(dir);
    this.changed.fire();
  }

  getChildren(node?: Node): Node[] {
    if (node) return 'exercises' in node ? node.exercises : [];
    const back = this.loaded && this.cameFrom(); // together with the exercises: a second draw would swallow a click on it
    return back ? [{ back }, ...this.topics] : this.topics;
  }
  getParent(node: Node): Node | undefined { return 'back' in node || 'exercises' in node ? undefined : this.topics.find((t) => t.topicDir === node.topicDir); }

  getTreeItem(node: Node): vscode.TreeItem {
    if ('back' in node) {
      const item = new vscode.TreeItem(backLabel(node.back));
      item.id = 'back';
      item.iconPath = icon('arrow-left');
      item.command = { command: 'teachIde.back', title: 'Back to Your Project' };
      return item;
    }
    if ('exercises' in node) {
      const item = new vscode.TreeItem(path.basename(node.topicDir), vscode.TreeItemCollapsibleState.Expanded);
      item.id = node.topicDir;
      item.iconPath = icon('folder');
      item.description = `${node.exercises.filter((e) => e.state === 'done').length} of ${node.exercises.length} passed`;
      item.tooltip = node.topicDir;
      item.contextValue = 'topic';
      return item;
    }
    const checking = this.checking.has(node.dir);
    const status = STATUS[node.state];
    const checks = node.tries > 1 ? `, ${node.tries} checks` : '';
    const item = new vscode.TreeItem(node.name);
    item.id = node.dir;
    item.iconPath = checking ? icon('loading~spin') : status.icon;
    item.description = checking ? 'checking...' : status.text + checks;
    item.tooltip = [`${node.name}: ${status.text}${checks}`, node.message].filter(Boolean).join('\n\n');
    item.contextValue = checking ? 'exercise-checking' : 'exercise';
    item.command = { command: 'teachIde.open', title: 'Open exercise', arguments: [node] };
    return item;
  }
}

type Roadmap = Awaited<ReturnType<typeof readRoadmaps>>[number];
type RoadmapNode = Roadmap | Roadmap['nodes'][number];

export class RoadmapTree implements vscode.TreeDataProvider<RoadmapNode> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  refresh(): void { this.changed.fire(); }

  async getChildren(node?: RoadmapNode): Promise<RoadmapNode[]> {
    if (!node) return readRoadmaps();
    return 'nodes' in node ? node.nodes : [];
  }

  getTreeItem(node: RoadmapNode): vscode.TreeItem {
    if ('nodes' in node) {
      const item = new vscode.TreeItem(node.title, vscode.TreeItemCollapsibleState.Collapsed);
      item.iconPath = icon('milestone');
      item.description = `${node.nodes.filter((n) => n.state === 'done').length} of ${node.nodes.length} done`;
      return item;
    }
    const item = new vscode.TreeItem(node.title);
    item.iconPath = ROADMAP_ICON[node.state] ?? STATUS.new.icon;
    item.description = { done: 'done', learning: 'learning', skip: 'skipped' }[node.state] ?? '';
    return item;
  }
}
