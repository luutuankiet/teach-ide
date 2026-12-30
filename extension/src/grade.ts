// One check of one exercise: runs `claude` once in the exercise folder and reads its verdict. No editor code here.
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { cleanEnv, graderArgs, parseVerdict, type Verdict } from './claude-args.ts';

export interface GradeOptions {
  claude: string;
  dir: string;
  model: string;
  /** Used when the exercise has no .grade/prompt.md of its own. */
  defaultPrompt: string;
  onProgress?: (text: string) => void;
  signal?: AbortSignal;
}
export type GradeResult =
  | (Verdict & { sessionId: string | null })
  | { verdict: null; reason: 'cancelled' | 'not-started' | 'unreadable'; detail: string };

const MAX_TEXT = 20_000;

export async function graderPrompt(dir: string, fallback: string): Promise<string> {
  const own = await fs.readFile(path.join(dir, '.grade', 'prompt.md'), 'utf8').catch(() => '');
  return own.trim() ? own : fallback;
}

export function graderEnv(env: NodeJS.ProcessEnv, dir: string): Record<string, string> {
  return {
    ...cleanEnv(env),
    TEACH_IDE_GRADER: '1',
    TEACH_IDE_EXERCISE_DIR: dir,
    TEACH_IDE_NODE: process.execPath,
    // gh-md-editor's own hooks go quiet when they see these.
    GMD_GRADING: '1',
    GMD_EXERCISE_CONTEXT: '1',
  };
}

/** One short line about what the grader is doing, or '' when there is nothing to say. */
export function progressLine(event: any): string {
  if (event?.type !== 'assistant' || !Array.isArray(event.message?.content)) return '';
  for (const part of event.message.content) {
    if (part?.type === 'tool_use' && part.name === 'Bash') return `running ${String(part.input?.command ?? '').split('\n')[0].slice(0, 60)}`;
    if (part?.type === 'tool_use' && part.name === 'Read') return `reading ${path.basename(String(part.input?.file_path ?? ''))}`;
  }
  return '';
}

export async function grade(options: GradeOptions): Promise<GradeResult> {
  const { claude, dir, model, signal, onProgress } = options;
  const prompt = await graderPrompt(dir, options.defaultPrompt);
  if (signal?.aborted) return { verdict: null, reason: 'cancelled', detail: '' };
  return new Promise((done) => {
    // Its own process group, so that cancelling also ends the programs it started.
    const child = spawn(claude, graderArgs(prompt, model), { cwd: dir, env: graderEnv(process.env, dir), stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    let sessionId: string | null = null;
    let result: string | null = null;
    let plain = '';
    let pending = '';
    const onLine = (line: string) => {
      let event: any = null;
      try { event = JSON.parse(line); } catch { /* plain text */ }
      if (!event || typeof event !== 'object') { plain = `${plain}${line}\n`.slice(-MAX_TEXT); return; }
      if (typeof event.session_id === 'string') sessionId = event.session_id;
      if (event.type === 'result' && typeof event.result === 'string') result = event.result;
      const text = progressLine(event);
      if (text) onProgress?.(text);
    };
    const killGroup = (how: NodeJS.Signals) => { try { process.kill(-child.pid!, how); } catch { /* already gone */ } };
    const cancel = () => { killGroup('SIGTERM'); setTimeout(killGroup, 3000, 'SIGKILL').unref(); };
    signal?.addEventListener('abort', cancel, { once: true });

    child.stdout.setEncoding('utf8').on('data', (text: string) => {
      const lines = (pending + text).split('\n');
      pending = lines.pop() ?? '';
      lines.forEach(onLine);
    });
    child.stderr.setEncoding('utf8').on('data', (text: string) => { plain = (plain + text).slice(-MAX_TEXT); });
    child.on('error', (error) => done({ verdict: null, reason: 'not-started', detail: error.message }));
    child.on('close', (code) => {
      signal?.removeEventListener('abort', cancel);
      if (signal?.aborted) return done({ verdict: null, reason: 'cancelled', detail: '' });
      if (pending) onLine(pending);
      const verdict = parseVerdict(result ?? plain);
      if (verdict) return done({ ...verdict, sessionId });
      done({ verdict: null, reason: 'unreadable', detail: `Exit code ${code}.\n${result ?? ''}\n${plain}`.trim() });
    });
  });
}
