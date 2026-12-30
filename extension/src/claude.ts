// Finds `claude`, and says whether it can be used.
import { execFile } from 'node:child_process';
import { promises as fs, constants } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as vscode from 'vscode';
import { cleanEnv } from './claude-args';

export const setting = <T>(key: string) => vscode.workspace.getConfiguration('teachIde').get<T>(key)!;

export function run(file: string, args: string[], timeout = 20_000, cwd = os.homedir()): Promise<{ ok: boolean; out: string; err: string }> {
  return new Promise((done) => execFile(file, args, { timeout, cwd, env: cleanEnv(process.env), maxBuffer: 4 << 20 }, (error, out, err) => done({ ok: !error, out: String(out), err: String(err).trim() || (error?.message ?? '') })));
}

/** Absolute path of a program on PATH or in the usual places. A window started from a dock has a short PATH. */
export async function findProgram(name: string): Promise<string | null> {
  const folders = [...(process.env.PATH ?? '').split(path.delimiter), path.join(os.homedir(), '.local/bin'), path.join(os.homedir(), '.claude/local'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin'];
  for (const folder of folders.filter(path.isAbsolute)) {
    const file = path.join(folder, name);
    if (await fs.access(file, constants.X_OK).then(() => true, () => false)) return file;
  }
  // Interactive too: many people set PATH in .bashrc or .zshrc only. The marker skips what those files print.
  if (!/^[\w-]+$/.test(name)) return null;
  const { out } = await run(process.env.SHELL || '/bin/sh', ['-lic', `printf '\\n@@%s\\n' "$(command -v ${name})"`], 5000);
  const file = /^@@(\/.+)$/m.exec(out)?.[1];
  return file && await fs.access(file, constants.X_OK).then(() => true, () => false) ? file : null;
}

export type ClaudeState = { path: string; version: string } | { problem: string };
const INSTALL = 'Install it from https://code.claude.com/docs/en/setup, or set teachIde.claudePath.';

export async function findClaude(): Promise<ClaudeState> {
  const file = setting<string>('claudePath') || await findProgram('claude');
  if (!file) return { problem: `Claude Code was not found on this machine. ${INSTALL}` };
  const [version, help] = await Promise.all([run(file, ['--version']), run(file, ['--help'])]);
  if (!version.ok) return { problem: `${file} does not start: ${version.err.slice(0, 200)}. ${INSTALL}` };
  const missing = ['--plugin-dir', '--session-id'].filter((flag) => !help.out.includes(flag));
  if (missing.length) return { problem: `Claude Code ${version.out.trim()} is too old (no ${missing.join(', ')}). Run: claude update` };
  return { path: file, version: version.out.trim() };
}

export async function signedIn(claude: string): Promise<boolean> {
  const { out } = await run(claude, ['auth', 'status']);
  try { return JSON.parse(out).loggedIn === true; } catch { return false; }
}

export async function pluginInstalled(claude: string): Promise<boolean> {
  const { out } = await run(claude, ['plugin', 'list', '--json']);
  try { return JSON.parse(out).some((p: { id?: string; enabled?: boolean }) => p.id === 'teach-ide@teach-ide' && p.enabled !== false); } catch { return false; }
}
