// Shows the result of a check: in the editor's pop-up window, else in an ordinary tab. The caller has a notification as the last way.
import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import { resultPage, type Result } from './result-page';

const VIEW = 'teachIde.result';
const PAGE = vscode.Uri.from({ scheme: 'teach-ide-result', path: '/Check result' });
const POPUP_GROUP = -4;
const LOAD_TIME = 5000;

const within = (work: Promise<unknown>, ms: number) => Promise.race([work.then(() => true), new Promise<false>((done) => setTimeout(done, ms, false))]);

export class ResultPage implements vscode.Disposable {
  private panel?: vscode.WebviewPanel;
  private waiting?: (panel: vscode.WebviewPanel) => void;
  private queue: Promise<unknown> = Promise.resolve();
  private registered: vscode.Disposable;

  constructor(private root: vscode.Uri, private log: (text: string) => void) {
    this.registered = vscode.window.registerCustomEditorProvider(VIEW, {
      openCustomDocument: (uri: vscode.Uri) => ({ uri, dispose() {} }),
      // Nobody waits for a page that a restarted window brings back, so it closes.
      resolveCustomEditor: (_document: vscode.CustomDocument, panel: vscode.WebviewPanel) => { if (this.waiting) this.waiting(panel); else panel.dispose(); },
    }, { webviewOptions: { retainContextWhenHidden: true } });
  }

  dispose() { this.registered.dispose(); this.panel?.dispose(); }

  /** True once the page is on screen. A result that is still open is replaced. */
  show(result: Result, onAction: (action: string) => void): Promise<boolean> {
    const shown = this.queue.then(async () => {
      await this.closeOld();
      // An internal command: the public API has no way to open the pop-up. With the pop-up turned off it opens a tab.
      const popup = () => vscode.commands.executeCommand('_workbench.openWith', PAGE, VIEW, [POPUP_GROUP, { modal: { maximized: false }, preview: false }]);
      const tab = async () => this.waiting?.(vscode.window.createWebviewPanel(VIEW, 'Check result', vscode.ViewColumn.Active, { retainContextWhenHidden: true }));
      // An older editor would open a split for it instead, and lose the learner's place.
      const hasPopup = vscode.workspace.getConfiguration('workbench.editor').inspect('useModal')?.defaultValue !== undefined;
      return hasPopup && await this.attempt(popup, result, onAction) || await this.attempt(tab, result, onAction);
    });
    this.queue = shown.catch(() => {});
    return shown;
  }

  private async closeOld(): Promise<void> {
    const old = this.panel;
    if (!old) return;
    this.panel = undefined;
    const closed = new Promise<void>((done) => { old.onDidDispose(() => done()); });
    old.dispose();
    await within(closed, 1000);
  }

  private async attempt(open: () => PromiseLike<unknown>, result: Result, onAction: (action: string) => void): Promise<boolean> {
    let mine: vscode.WebviewPanel | undefined;
    const ready = new Promise<void>((done) => { this.waiting = (panel) => { mine = panel; this.waiting = undefined; this.fill(panel, result, done, onAction); }; });
    try {
      if (await within(Promise.all([open(), ready]), LOAD_TIME)) return true;
      this.log('The result page did not load.');
    } catch (error) { this.log(`The result page did not open: ${(error as Error).message}`); }
    this.waiting = undefined;
    if (this.panel === mine) this.panel = undefined;
    mine?.dispose();
    return false;
  }

  private fill(panel: vscode.WebviewPanel, result: Result, ready: () => void, onAction: (action: string) => void): void {
    this.panel = panel;
    panel.webview.options = { enableScripts: true, localResourceRoots: [this.root] };
    let action: string | undefined;
    panel.webview.onDidReceiveMessage((message: { type: string; action?: string }) => {
      if (message.type === 'ready') return ready();
      action = message.action;
      panel.dispose();
    });
    panel.onDidDispose(() => {
      if (this.panel !== panel) return; // replaced by a newer result
      this.panel = undefined;
      if (action) onAction(action);
      // Back to the exercise file. This event comes before the editor is told to close the page, so the focus has to wait for that.
      else setTimeout(() => void vscode.commands.executeCommand('workbench.action.focusActiveEditorGroup'));
    });
    const at = (name: string) => String(panel.webview.asWebviewUri(vscode.Uri.joinPath(this.root, name)));
    panel.webview.html = resultPage(result, { script: at('result.js'), style: at('result.css'), source: panel.webview.cspSource, nonce: randomBytes(16).toString('hex') });
  }
}
