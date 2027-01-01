// The pane on the right: a page with a terminal in it. Everything the page sends is checked here.
import { randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import * as vscode from 'vscode';
import type { Chats, Screen } from './chats';
import { parseExerciseLink, parseLink, type FileLink } from './links';
import { mark } from './marks';

export async function openFile(link: FileLink) {
  const isFile = (await fs.stat(link.path).catch(() => null))?.isFile();
  if (!isFile) return void vscode.window.showWarningMessage(`teach-ide: there is no file ${link.path}`);
  const [from, to] = [(link.line ?? 1) - 1, (link.endLine ?? link.line ?? 1) - 1];
  const selection = link.line ? new vscode.Range(from, 0, Math.max(from, to), 0) : undefined;
  await vscode.commands.executeCommand('vscode.open', vscode.Uri.file(link.path), { selection, preview: true });
  void mark('linkOpened');
}

export class Pane implements vscode.WebviewViewProvider, Screen {
  private view?: vscode.WebviewView;
  private ready = false;
  private wantSample = false;

  constructor(private context: vscode.ExtensionContext, private chats: Chats) {
    context.subscriptions.push(chats.onDidChange(() => this.state()), vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('teachIde.chatFontSize') || e.affectsConfiguration('editor.fontSize')) this.font();
    }));
  }

  resolveWebviewView(view: vscode.WebviewView) {
    this.view = view;
    this.ready = false;
    const root = vscode.Uri.joinPath(this.context.extensionUri, 'dist');
    view.webview.options = { enableScripts: true, localResourceRoots: [root] };
    view.webview.onDidReceiveMessage((m) => this.receive(m));
    view.onDidDispose(() => { if (this.view === view) { this.view = undefined; this.ready = false; this.chats.leave(); } });
    const at = (name: string) => view.webview.asWebviewUri(vscode.Uri.joinPath(root, name));
    const nonce = randomBytes(16).toString('hex');
    view.webview.html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${view.webview.cspSource} 'unsafe-inline'; font-src ${view.webview.cspSource}">
<link rel="stylesheet" href="${at('xterm.css')}"><link rel="stylesheet" href="${at('pane.css')}"></head>
<body><script nonce="${nonce}" src="${at('pane.js')}"></script></body></html>`;
  }

  private post(message: object) { if (this.ready) void this.view?.webview.postMessage(message); }
  private state() {
    this.post({ type: 'state', current: this.chats.current ?? null, chats: this.chats.list().map(({ id, title, state, place }) => ({ id, title, state, place })) });
  }

  private font() {
    const size = vscode.workspace.getConfiguration('teachIde').get<unknown>('chatFontSize');
    this.post({ type: 'font', size: typeof size === 'number' ? Math.min(24, Math.max(8, size)) : null });
  }
  private async saveFont(size: unknown) {
    const value = typeof size === 'number' && size >= 8 && size <= 24 ? size : undefined;
    try { await vscode.workspace.getConfiguration('teachIde').update('chatFontSize', value, vscode.ConfigurationTarget.Global); }
    catch (e) { void vscode.window.showWarningMessage(`teach-ide: the chat zoom was not saved. ${(e as Error).message}`); }
  }

  private async receive(m: { type?: unknown; id?: unknown; data?: unknown; cols?: unknown; rows?: unknown; size?: unknown; to?: unknown }) {
    const text = typeof m?.data === 'string' ? m.data : '';
    const id = typeof m?.id === 'string' ? m.id : '';
    const size = (n: unknown) => Math.min(500, Math.max(2, Math.floor(Number(n)) || 2));
    switch (m?.type) {
      case 'ready':
        this.ready = true;
        this.font(); // before a chat is drawn, so it starts at the right size
        if (this.wantSample) await this.sample(); // first, or the page would go to a running chat
        this.state();
        return this.chats.refresh();
      case 'view': return this.chats.view(id, size(m.cols), size(m.rows));
      case 'resize': return this.chats.resize(id, size(m.cols), size(m.rows));
      case 'input': return this.chats.input(id, text);
      case 'font': return this.saveFont(m.size);
      case 'scroll': return m.to === 'up' || m.to === 'down' || m.to === 'end' ? this.chats.scroll(id, m.to) : undefined;
      case 'pick': return this.chats.focus(id);
      case 'resume': return void await this.chats.resume(id);
      case 'stop': return this.chats.stop(id);
      case 'new': return vscode.commands.executeCommand('teachIde.newChat');
      case 'setup': return vscode.commands.executeCommand('teachIde.setup');
      case 'sample': return this.chats.showSample();
      case 'copy':
        if (!text) return;
        await vscode.env.clipboard.writeText(text);
        this.post({ type: 'copied' });
        return mark('textCopied');
      case 'paste': return this.post({ type: 'paste', data: await vscode.env.clipboard.readText() });
      case 'link': {
        const link = parseLink(text, this.chats.linkBase);
        if (link) return openFile(link);
        const exercise = parseExerciseLink(text, this.chats.linkBase);
        if (exercise) return vscode.commands.executeCommand('teachIde.openLinked', exercise);
        if (/^https?:\/\//i.test(text)) return void await vscode.env.openExternal(vscode.Uri.parse(text));
      }
    }
  }

  async show(keepFocus = false) { await vscode.commands.executeCommand('teachIde.chat.focus', { preserveFocus: keepFocus }); this.state(); }
  reset(id: string, replay: string) { this.post({ type: 'reset', id, data: replay }); }
  data(id: string, data: string) { this.post({ type: 'data', id, data }); }
  async sample() {
    this.wantSample = !this.ready;
    const file = path.join(this.context.extensionPath, 'media', 'sample.md');
    const link = `\x1b]8;;${this.chats.linkBase}?path=${encodeURIComponent(file)}&line=4\x1b\\\x1b[36;4msample.md:4\x1b[0m\x1b]8;;\x1b\\`;
    const lines = ['\x1b[1mTry links and copying\x1b[0m', '', `1. Click this file name: ${link}`, '   It opens at line 4.', '', '2. Drag over this sentence with the mouse.', '   Then press Copy on the card that appears.', '', '\x1b[2mStart a chat with + New when you are ready.\x1b[0m'];
    this.post({ type: 'sample', data: lines.join('\r\n') });
  }
}
