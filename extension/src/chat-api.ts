// What the chat half offers to the exercise half. extension.ts builds one ChatService and hands it to registerExercises().
import type * as vscode from 'vscode';
import type { Kind } from './claude-args';
import type { ClaudeState } from './claude';

export interface StartChat {
  kind: Kind;
  /** Absolute folder the chat runs in. */
  cwd: string;
  title: string;
  /** Exercise folder, for exercise and grading chats. Sets TEACH_IDE_EXERCISE_DIR and TEACH_IDE_PAIR. */
  exercise?: string;
  /** Context for the first turn (TEACH_IDE_CHAT_NOTE). */
  note?: string;
  /** Added last, so it wins over what the kind sets. */
  env?: Record<string, string>;
  /** Sent as the person's first message. */
  prompt?: string;
  /** Continue this Claude session (for example the one a check just used) instead of starting a new one. */
  resumeSession?: string;
}

export interface ChatInfo {
  /** Also the Claude session id. */
  id: string;
  kind: Kind;
  cwd: string;
  title: string;
  exercise?: string;
  state: 'running' | 'stopped';
  /** tmux: outlives the window. pane: ends with it. editor: a terminal in an editor tab, when the pane cannot run one. */
  place: 'tmux' | 'pane' | 'editor';
  /** Milliseconds since 1970. */
  startedAt: number;
}

export interface ChatEnded {
  chat: ChatInfo;
  /** stopped: the person pressed Stop. exited: claude ended by itself. */
  reason: 'stopped' | 'exited';
  /** True when the transcript was deleted, which happens to grading chats. */
  transcriptDeleted: boolean;
}

export interface ChatService {
  /** Starts a chat and shows it. Null when it could not start; the person has then already been told why. */
  start(options: StartChat): Promise<ChatInfo | null>;
  /** Running chats first, newest first. Includes chats other windows started in tmux. */
  list(): ChatInfo[];
  /** Shows a running chat, or continues a stopped one. */
  resume(id: string): Promise<ChatInfo | null>;
  /** Ends the chat and removes its row. A grading chat's transcript is deleted too. */
  stop(id: string): Promise<void>;
  /** Brings the pane forward, on this chat when an id is given. */
  focus(id?: string): Promise<void>;
  /** Shows the chat pane and leaves the keyboard where it is. */
  showQuietly(): Promise<void>;
  /** Shows the "try links and copying" sample in the pane. Starts no process. */
  showSample(): Promise<void>;
  /** The claude program and its version, or what is wrong. Cached; pass true to look again. */
  claude(fresh?: boolean): Promise<ClaudeState>;
  /** Path of a usable tmux, or null. */
  tmux(): Promise<string | null>;
  readonly onDidChange: vscode.Event<void>;
  readonly onDidEnd: vscode.Event<ChatEnded>;
}

// Commands and context keys, split between the halves.
// Chat half: teachIde.newChat, teachIde.tryPane; teachIde.chatStarted, .linkOpened, .textCopied.
// Exercise half: every other teachIde.* command; teachIde.claudeReady, .pluginInstalled, .tmuxFound, .hasExercises.
// It exports this from src/register-exercises.ts:
export type RegisterExercises = (context: vscode.ExtensionContext, chats: ChatService) => void | Promise<void>;
