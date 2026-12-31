// The chat manager: which chats exist, where each one runs, and what happens when it ends.
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import * as vscode from 'vscode';
import type { ChatEnded, ChatInfo, ChatService, StartChat } from './chat-api';
import { chatArgs, chatEnv, cleanEnv } from './claude-args';
import { findClaude, type ClaudeState } from './claude';
import { appendAttempt, deleteTranscript, transcripts } from './exercises';
import { mark } from './marks';
import { ptySpawn, type Pty } from './pty';
import { attachArgs, clientEnv, findTmux, killTmux, listTmux, scrollTmux, startTmux, tmuxHas, type ScrollTo } from './tmux';

const REPLAY = 200_000; // characters kept to redraw a chat that has no tmux
const ROW = 'chat:'; // one saved key per chat, so two windows do not overwrite each other

/** What the pane shows. The manager calls it; it never calls back except through the public methods. */
export interface Screen {
  show(keepFocus?: boolean): Promise<void>;
  sample(): Promise<void>;
  /** Clears the page, then draws `replay` without reacting to what is in it. */
  reset(chatId: string, replay: string): void;
  data(chatId: string, data: string): void;
}
interface Live { pty: Pty; replay: string; modes: Map<string, string>; stopping: boolean }

export class Chats implements ChatService, vscode.Disposable {
  private chats = new Map<string, ChatInfo>();
  private live = new Map<string, Live>();
  private terminals = new Map<string, vscode.Terminal>();
  private changed = new vscode.EventEmitter<void>();
  private ended = new vscode.EventEmitter<ChatEnded>();
  private found?: Promise<ClaudeState>;
  private size = { cols: 80, rows: 30 };
  screen?: Screen;
  current?: string;
  readonly onDidChange = this.changed.event;
  readonly onDidEnd = this.ended.event;

  constructor(private context: vscode.ExtensionContext) {
    for (const key of context.globalState.keys().filter((k) => k.startsWith(ROW))) {
      const row = context.globalState.get<ChatInfo>(key);
      if (row) this.chats.set(row.id, { ...row, state: 'stopped' });
    }
    context.subscriptions.push(this, vscode.window.onDidCloseTerminal((t) => {
      for (const [id, terminal] of this.terminals) if (terminal === t) { this.terminals.delete(id); void this.finish(id, 'exited'); }
    }));
  }

  get linkBase() { return `${vscode.env.uriScheme}://${this.context.extension.id}/open`; }
  list() {
    return [...this.chats.values()].sort((a, b) => Number(b.state === 'running') - Number(a.state === 'running') || b.startedAt - a.startedAt);
  }
  tmux() { return findTmux(); }
  claude(fresh = false) {
    if (fresh || !this.found) {
      const look = this.found = findClaude();
      // A failed lookup is not kept: the person may be installing it right now.
      void look.then((s) => { if ('problem' in s && this.found === look) this.found = undefined; });
    }
    return this.found;
  }

  /** Brings in chats tmux kept while no window was open, or that another window started or stopped. */
  async refresh() {
    if (!vscode.workspace.isTrusted) return;
    const before = JSON.stringify(this.list());
    const sessions = await listTmux();
    for (const s of sessions) {
      const known = this.chats.get(s.sessionId);
      this.chats.set(s.sessionId, { id: s.sessionId, kind: s.kind, cwd: s.cwd, title: s.title, exercise: s.exercise, startedAt: known?.startedAt ?? this.context.globalState.get<ChatInfo>(ROW + s.sessionId)?.startedAt ?? Date.now(), state: 'running', place: 'tmux' });
    }
    const alive = new Set(sessions.map((s) => s.sessionId));
    for (const chat of [...this.chats.values()]) {
      if (chat.place !== 'tmux' || alive.has(chat.id) || this.live.has(chat.id)) continue;
      if (chat.state === 'running') await this.finish(chat.id, 'exited'); // it ended while nobody was looking at it
    }
    if (JSON.stringify(this.list()) !== before) this.changed.fire();
  }

  async start(options: StartChat) {
    const id = options.resumeSession ?? randomUUID();
    const chat: ChatInfo = { id, kind: options.kind, cwd: options.cwd, title: options.title, exercise: options.exercise, state: 'running', place: 'pane', startedAt: Date.now() };
    return this.launch(chat, !!options.resumeSession, options);
  }

  async resume(id: string) {
    const chat = this.chats.get(id);
    if (!chat) return null;
    if (chat.state === 'running') { await this.focus(id); return chat; }
    if ((await transcripts(id)).length) return this.launch({ ...chat }, true, {});
    // Claude never wrote this one down (it was closed before the first message), so start it afresh.
    await this.forget(id);
    return this.launch({ ...chat, id: randomUUID() }, false, {});
  }

  private async launch(chat: ChatInfo, resume: boolean, more: Partial<StartChat>): Promise<ChatInfo | null> {
    const fail = (text: string) => { void vscode.window.showErrorMessage(`teach-ide: ${text}`); return null; };
    if (!vscode.workspace.isTrusted) return fail('chats start only in a trusted folder. Trust this folder first.');
    if (!path.isAbsolute(chat.cwd) || !(await fs.stat(chat.cwd).catch(() => null))?.isDirectory()) return fail(`the folder ${chat.cwd} is not there.`);
    const claude = await this.claude();
    if ('problem' in claude) return fail(claude.problem);

    const pluginDir = path.join(this.context.extensionPath, 'dist', 'plugin');
    const argv = [claude.path, ...chatArgs({ kind: chat.kind, sessionId: chat.id, resume, pluginDir, prompt: more.prompt })];
    const own = { ...chatEnv({ kind: chat.kind, linkBase: this.linkBase, exercise: chat.exercise, note: more.note }), ...more.env };
    const env = { ...cleanEnv(process.env), ...own };
    const spawn = ptySpawn();
    if (spawn && await this.tmux()) {
      const problem = await startTmux({ sessionId: chat.id, kind: chat.kind, cwd: chat.cwd, exercise: chat.exercise, title: chat.title }, env, argv, this.size.cols, this.size.rows);
      if (problem) return fail(`tmux could not start the chat: ${problem}`);
      chat.place = 'tmux';
    } else if (spawn) {
      try { this.attach(chat, spawn(argv[0], argv.slice(1), { ...this.size, cwd: chat.cwd, name: 'xterm-256color', env: { ...env, TERM: 'xterm-256color', COLORTERM: 'truecolor' } })); } catch (e) { return fail(`the chat could not start: ${String(e)}`); }
      chat.place = 'pane';
    } else {
      chat.place = 'editor';
      const terminal = vscode.window.createTerminal({ name: chat.title, cwd: chat.cwd, shellPath: argv[0], shellArgs: argv.slice(1), env: own, location: vscode.TerminalLocation.Editor });
      this.terminals.set(chat.id, terminal);
    }
    chat.state = 'running';
    this.chats.set(chat.id, chat);
    await this.context.globalState.update(ROW + chat.id, chat);
    void mark('chatStarted');
    this.changed.fire();
    await this.focus(chat.id);
    return chat;
  }

  private attach(chat: ChatInfo, pty: Pty) {
    const live: Live = { pty, replay: '', modes: new Map(), stopping: false };
    this.live.set(chat.id, live);
    pty.onData((data) => {
      if (this.live.get(chat.id) !== live) return;
      // tmux redraws by itself on attach, so only a direct chat is remembered.
      if (chat.place !== 'tmux') {
        live.replay = (live.replay + data).slice(-REPLAY);
        // Full screen, mouse and paste modes were switched on once, maybe before the part we kept.
        for (const [, codes, how] of data.matchAll(/\x1b\[\?([\d;]+)([hl])/g)) for (const code of codes.split(';')) live.modes.set(code, how);
      }
      if (this.current === chat.id) this.screen?.data(chat.id, data);
    });
    pty.onExit(async () => {
      if (this.live.get(chat.id) !== live) return;
      this.live.delete(chat.id);
      if (live.stopping) return;
      if (chat.place === 'tmux' && await tmuxHas(chat.id)) return; // only our view of it closed
      await this.finish(chat.id, 'exited');
    });
  }

  /** The pane is ready to draw this chat at this size. */
  async view(id: string, cols: number, rows: number) {
    this.size = { cols, rows };
    const chat = this.chats.get(id);
    if (!chat || chat.state !== 'running' || chat.place === 'editor') return;
    if (this.current !== id) this.detachView();
    this.current = id;
    const live = this.live.get(id);
    const modes = [...live?.modes ?? []].filter(([, how]) => how === 'h').map(([code]) => `\x1b[?${code}h`).join('');
    this.screen?.reset(id, live && chat.place !== 'tmux' ? modes + live.replay : '');
    if (chat.place === 'tmux') {
      // A fresh client repaints everything, which is what a new or re-shown page needs.
      this.dropClient(id);
      const [bin, spawn] = [await this.tmux(), ptySpawn()];
      if (bin && spawn && this.current === id) this.attach(chat, spawn(bin, attachArgs(id), { cols, rows, cwd: chat.cwd, name: 'xterm-256color', env: clientEnv() }));
    } else if (live) {
      // Two sizes in a row make a full screen program paint itself again.
      live.pty.resize(cols, Math.max(2, rows - 1));
      setTimeout(() => { if (this.live.get(id) === live) live.pty.resize(this.size.cols, this.size.rows); }, 50);
    }
  }
  private dropClient(id: string) {
    const live = this.live.get(id);
    if (!live) return;
    this.live.delete(id);
    live.pty.kill();
  }
  private detachView() {
    if (this.current && this.chats.get(this.current)?.place === 'tmux') this.dropClient(this.current);
    this.current = undefined;
  }
  leave() { this.detachView(); }
  input(id: string, data: string) { this.live.get(id)?.pty.write(data); }
  /** For a chat in tmux. The page scrolls the others by itself. */
  async scroll(id: string, to: ScrollTo) { if (this.live.has(id) && this.chats.get(id)?.place === 'tmux') await scrollTmux(id, to); }
  resize(id: string, cols: number, rows: number) {
    this.size = { cols, rows };
    this.live.get(id)?.pty.resize(cols, rows);
  }

  async stop(id: string) {
    const chat = this.chats.get(id);
    if (!chat) return;
    const live = this.live.get(id);
    if (live) live.stopping = true;
    if (chat.place === 'tmux') await killTmux(id);
    if (live) {
      const gone = new Promise<void>((done) => live.pty.onExit(done));
      live.pty.kill();
      const timer = setTimeout(() => { try { live.pty.kill('SIGKILL'); } catch { /* already gone */ } }, 3000);
      await Promise.race([gone, new Promise((r) => setTimeout(r, 5000))]);
      clearTimeout(timer);
      this.live.delete(id);
    }
    const terminal = this.terminals.get(id);
    this.terminals.delete(id);
    terminal?.dispose();
    await this.finish(id, 'stopped');
  }

  /** After the process is gone, so Claude cannot write the transcript again behind us. */
  private async finish(id: string, reason: ChatEnded['reason']) {
    const chat = this.chats.get(id);
    if (!chat) return;
    await this.forget(id);
    if (this.current === id) this.current = undefined;
    const transcriptDeleted = chat.kind === 'grading';
    if (transcriptDeleted) {
      await deleteTranscript(id);
      if (chat.exercise) await appendAttempt(chat.exercise, { event: 'chat-deleted', session_id: id }).catch(() => {});
    }
    this.ended.fire({ chat: { ...chat, state: 'stopped' }, reason, transcriptDeleted });
    this.changed.fire();
  }
  private async forget(id: string) {
    this.chats.delete(id);
    await this.context.globalState.update(ROW + id, undefined);
  }

  async focus(id?: string) {
    const terminal = id && this.terminals.get(id);
    if (terminal) return terminal.show();
    if (id && this.chats.get(id)?.state === 'running' && this.current !== id) {
      this.detachView();
      this.current = id;
      this.changed.fire();
    }
    await this.screen?.show();
  }
  /** Shows the pane and leaves the keyboard where it is: taking it would close a command list the person just opened. */
  async showQuietly() { await this.screen?.show(true); }
  async showSample() { this.detachView(); await this.screen?.show(); await this.screen?.sample(); this.changed.fire(); }

  /** tmux chats go on without us; the others end with the window and stay in the list as stopped. */
  dispose() { for (const live of this.live.values()) { live.stopping = true; try { live.pty.kill(); } catch { /* already gone */ } } }
}
