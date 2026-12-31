// The exercise home: one editor tab with all pages in it, and the answers to what the page asks for.
import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import type { Exercise } from '../exercises';
import type { HomeData } from './data';
import { openHome, type Home } from './home';
import { readMessage, readView, type ExerciseAction, type FocusChange, type Save, type ToHome } from './messages';
import { homePage } from './page';
import { saveChange, saveFocus } from './saves';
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

/** `changed` says that something in an exercise folder changed. */
export function registerHome(context: vscode.ExtensionContext, { find, reveal, log }: Needs): vscode.Disposable & { changed(): void; show(action: 'showOnMap' | 'pick', dir: string): void; markDone(dir: string): Promise<void> } {
  const root = vscode.Uri.joinPath(context.extensionUri, 'dist');
  const starterFile = context.asAbsolutePath('dist/plugin/skills/teach-ide/scripts/skill-map.json');
  const folders = () => (vscode.workspace.workspaceFolders ?? []).filter((f) => f.uri.scheme === 'file').map((f) => f.uri.fsPath);
  let home: Promise<Home> | undefined;
  let data: HomeData | null = null;
  let panel: vscode.WebviewPanel | undefined;
  let watch: HomeWatch | undefined;
  let timer: NodeJS.Timeout | undefined;
  /** Sent again when the tab is shown: a hidden tab gets no messages, and the page waits for this one. */
  let lastSaved: ToHome | undefined;

  /** Chosen in the side bar while the page was not there to take it. */
  let waiting: ToHome | undefined;
  let isReady = false;
  function flush(): void {
    if (!waiting || !isReady || !panel?.visible) return;
    post(waiting);
    waiting = undefined;
  }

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

  /** The answer goes out after the new data, so the page then shows what is in the file, also when the change was refused. */
  async function onFocus(change: FocusChange): Promise<void> {
    const answer: ToHome = { type: 'saved', ask: change.ask, session: null, problem: null };
    try { answer.session = await saveFocus(change); } catch (error) {
      log(`Exercise home, focus session: ${error}`);
      answer.problem = (error as Error).message;
    }
    await refresh();
    lastSaved = answer;
    post(answer);
  }

  async function onSave(save: Save): Promise<void> {
    if ('focus' in save) return onFocus(save.focus);
    try { if (!await saveChange(save, data)) return; } catch (error) {
      if ('pins' in save) return post({ type: 'pinsRefused', pins: save.pins, message: (error as Error).message });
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
        isReady = true;
        const isRead = refresh(); // says "busy" first, so the page waits for the new data
        flush();
        return isRead;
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
    opened.onDidDispose(() => { clearTimeout(timer); watch?.dispose(); panel = watch = undefined; isReady = false; });
    opened.onDidChangeViewState(({ webviewPanel }) => {
      if (!webviewPanel.visible || wasVisible) { wasVisible = webviewPanel.visible; return; }
      wasVisible = true;
      postData(); // messages sent to a hidden page are lost
      if (lastSaved) post(lastSaved);
      void refresh();
      flush();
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

  function show(action: 'showOnMap' | 'pick', dir: string): void {
    waiting = { type: 'item', action, dir };
    open();
    flush();
  }
  /** The home may not be open yet, and its saved answer may be older than the exercise. */
  async function markDone(dir: string): Promise<void> {
    await source();
    if (!data?.exercises.some((e) => e.dir === dir)) await refresh();
    await onSave({ mark: { dir, done: true } });
  }

  const parts = vscode.Disposable.from(
    vscode.commands.registerCommand('teachIde.home', open),
    // The page itself knows where it was: the editor keeps its state and hands it back.
    vscode.window.registerWebviewPanelSerializer(TYPE, { async deserializeWebviewPanel(old) { if (panel) old.dispose(); else use(old); } }),
    vscode.workspace.onDidChangeWorkspaceFolders(changed),
  );
  return { changed, show, markDone, dispose() { parts.dispose(); panel?.dispose(); void home?.then((opened) => opened.close(), () => {}); } };
}
