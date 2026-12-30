// A terminal without a compiler: the editor and its remote server ship node-pty prebuilt.
import { createRequire } from 'node:module';
import path from 'node:path';
import * as vscode from 'vscode';

export interface Pty {
  onData(cb: (data: string) => void): void;
  onExit(cb: () => void): void;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(signal?: string): void;
}
type Spawn = (file: string, args: string[], options: object) => Pty;
let found: Spawn | null | undefined;

export function ptySpawn(): Spawn | null {
  if (process.env.TEACH_IDE_NO_PTY) return null; // for testing the editor tab fallback
  if (found !== undefined) return found;
  // Desktop builds pack the JavaScript in node_modules.asar, which Electron can require from; older ones and the remote server use a plain folder.
  const load = createRequire(path.join(vscode.env.appRoot, 'package.json'));
  for (const folder of ['node_modules.asar', 'node_modules']) {
    try { return (found = load(path.join(vscode.env.appRoot, folder, 'node-pty')).spawn as Spawn); } catch { /* try the next place */ }
  }
  return (found = null);
}
