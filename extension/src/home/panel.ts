// The exercise home: one editor tab with all pages in it, and the answers to what the page asks for.
import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import type { Exercise } from '../exercises';
import type { HomeData } from './data';
import { openHome, type Home } from './home';
import { readMessage, readView, type ExerciseAction, type Save, type ToHome } from './messages';
import { homePage } from './page';
import { saveChange } from './saves';
import { HomeWatch } from './watch';

const TYPE = 'teachIde.home';
const VIEW_KEY = 'homeView';
const CHANGE_DELAY = 800;
const COMMANDS: Record<Exclude<ExerciseAction, 'reveal'>, string> = { open: 'teachIde.open', check: 'teachIde.check', chat: 'teachIde.chatAbout' };

type Needs = {
  find: (dir: string) => Promise<Exercise | null | undefined>;
  reveal: (exercise: Exercise) => Promise<void>;
  log: (text: string) => void;
};

/** `changed` says that exercises were added or removed. */
export function registerHome(context: vscode.ExtensionContext, { find, reveal, log }: Needs): vscode.Disposable & { changed(): void } {
  const root = vscode.Uri.joinPath(context.extensionUri, 'dist');
  const starterFile = context.asAbsolutePath('dist/plugin/skills/teach-ide/scripts/skill-map.json');
  const folders = () => (vscode.workspace.workspaceFolders ?? []).filter((f) => f.uri.scheme === 'file').map((f) => f.uri.fsPath);
  let home: Promise<Home> | undefined;
  let data: HomeData | null = null;
  let panel: vscode.WebviewPanel | undefined;
  let watch: HomeWatch | undefined;
  let timer: NodeJS.Timeout | undefined;

  const post = (message: ToHome) => { void panel?.webview.postMessage(message); };
  const postData = () => { if (data) { watch?.follow(data); post({ type: 'data', data }); } };
  const take = (answer: unknown) => { data = answer as HomeData | null; postData(); };

  /** Starts with the first tab. Shows the saved answer at once; a refresh then brings the true one. */
  function source(): Promise<Home> {
    return home ??= openHome({ folder: context.globalStorageUri.fsPath, projects: folders, starterFile, workerFile: context.asAbsolutePath('dist/home-worker.js') })
      .then((opened) => { opened.onChange(take); take(opened.current()); return opened; });
  }

  async function refresh(): Promise<void> {
    clearTimeout(timer);
    post({ type: 'busy', busy: true });
    try { await (await source().catch((error) => { home = undefined; throw error; })).refresh(); } catch (error) {
      log(`Exercise home: ${(error as Error).stack}`);
      post({ type: 'failed', message: (error as Error).message });
    }
    post({ type: 'busy', busy: false });
  }
  /** Files often change several at a time. A hidden tab reads nothing: it refreshes when it is shown again. */
  function changed(): void {
    clearTimeout(timer);
    if (panel?.visible) timer = setTimeout(refresh, CHANGE_DELAY);
  }

  async function onExercise(action: ExerciseAction, dir: string): Promise<void> {
    const listed = data?.exercises.some((e) => e.dir === dir);
    const exercise = listed && await find(dir);
    if (!exercise) return void vscode.window.showWarningMessage('This exercise cannot be found any more. Refresh the exercise home.');
    if (action === 'reveal') return reveal(exercise);
    await vscode.commands.executeCommand(COMMANDS[action], exercise);
  }

  async function onSearch(id: number, query: string): Promise<void> {
    try { post({ type: 'found', id, found: await (await source()).search(query) }); } catch (error) {
      log(`Exercise home, search: ${error}`);
      post({ type: 'found', id, found: null });
    }
  }

  async function onSave(save: Save): Promise<void> {
    try { if (!await saveChange(save, data)) return; } catch (error) {
      return void vscode.window.showWarningMessage(`This was not saved. ${(error as Error).message}`);
    }
    await refresh();
  }

  async function onMessage(raw: unknown): Promise<void> {
    const message = readMessage(raw);
    if (!message) return log('Exercise home: a message that is not valid was refused.');
    switch (message.type) {
      case 'ready': {
        const view = readView(context.globalState.get(VIEW_KEY));
        if (view) post({ type: 'view', view });
        postData();
        return refresh();
      }
      case 'refresh': return refresh();
      case 'firstExercise': return void await vscode.commands.executeCommand('teachIde.firstExercise');
      case 'view': return void await context.globalState.update(VIEW_KEY, message.view);
      case 'exercise': return onExercise(message.action, message.dir);
      case 'save': return onSave(message.save);
      case 'search': return onSearch(message.id, message.query);
    }
  }

  function use(opened: vscode.WebviewPanel): void {
    panel = opened;
    watch = new HomeWatch(changed);
    opened.webview.options = { enableScripts: true, localResourceRoots: [root] };
    opened.onDidDispose(() => { clearTimeout(timer); watch?.dispose(); panel = watch = undefined; });
    opened.onDidChangeViewState(({ webviewPanel }) => {
      if (!webviewPanel.visible || wasVisible) { wasVisible = webviewPanel.visible; return; }
      wasVisible = true;
      postData(); // messages sent to a hidden page are lost
      void refresh();
    });
    let wasVisible = opened.visible;
    opened.webview.onDidReceiveMessage((raw) => onMessage(raw).catch((error) => log(`Exercise home: ${error}`)));
    const at = (name: string) => String(opened.webview.asWebviewUri(vscode.Uri.joinPath(root, name)));
    opened.webview.html = homePage({ script: at('home.js'), style: at('home.css'), source: opened.webview.cspSource, nonce: randomBytes(16).toString('hex') });
  }

  function open(): void {
    if (panel) return panel.reveal();
    use(vscode.window.createWebviewPanel(TYPE, 'Exercise Home', vscode.ViewColumn.Active, { enableScripts: true, localResourceRoots: [root], retainContextWhenHidden: true }));
  }

  const parts = vscode.Disposable.from(
    vscode.commands.registerCommand('teachIde.home', open),
    // The page itself knows where it was: the editor keeps its state and hands it back.
    vscode.window.registerWebviewPanelSerializer(TYPE, { async deserializeWebviewPanel(old) { if (panel) old.dispose(); else use(old); } }),
    vscode.workspace.onDidChangeWorkspaceFolders(changed),
  );
  return { changed, dispose() { parts.dispose(); panel?.dispose(); void home?.then((opened) => opened.close(), () => {}); } };
}
