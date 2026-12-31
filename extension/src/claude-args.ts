// Pure helpers: the arguments and environment of `claude`, and reading what it prints.
export type Kind = 'general' | 'exercise' | 'grading';
export interface ChatSpec { kind: Kind; sessionId: string; resume: boolean; pluginDir: string; prompt?: string }

export const PLUGIN_COMMAND = ['plugin', 'install', 'teach-ide', '--marketplace', 'luutuankiet/teach-ide'];

export function chatArgs(spec: ChatSpec): string[] {
  const args = ['--plugin-dir', spec.pluginDir, spec.resume ? '--resume' : '--session-id', spec.sessionId];
  return spec.prompt ? [...args, spec.prompt] : args;
}

export function chatEnv(spec: { kind: Kind; linkBase: string; exercise?: string; note?: string }): Record<string, string> {
  return {
    TEACH_IDE_CHAT: '1',
    TEACH_IDE_LINK_BASE: spec.linkBase,
    TEACH_IDE_NODE: process.execPath,
    GMD_EXERCISE_CONTEXT: '1', // gh-md-editor's own hook goes quiet when it sees this, so the exercise context is given once
    ...(spec.exercise ? { TEACH_IDE_EXERCISE_DIR: spec.exercise, TEACH_IDE_PAIR: '1' } : {}),
    ...(spec.kind === 'grading' ? { TEACH_IDE_GRADER: '1' } : {}),
    ...(spec.note ? { TEACH_IDE_CHAT_NOTE: spec.note } : {}),
  };
}

/** The environment without what belongs to another Claude session, another tmux or this editor. */
export function cleanEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  const foreign = /^(CLAUDECODE|CLAUDE_JOB_DIR$|CLAUDE_CODE_(ENTRYPOINT|SSE_PORT|SESSION_ID|CHILD_SESSION)|TEACH_IDE_|GMD_|PAIR_PROGRAMMING_|TMUX|VSCODE_|ELECTRON_|NODE_OPTIONS$)/;
  return Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => e[1] !== undefined && !foreign.test(e[0])));
}

export const graderArgs = (prompt: string, model: string) => ['-p', prompt, '--model', model, '--setting-sources', 'project', '--output-format', 'stream-json', '--verbose', '--allowedTools', 'Bash Read'];

export interface Verdict { verdict: 'pass' | 'retry'; message: string }

/** The last line that is JSON with a verdict; chatter around it does not matter. */
export function parseVerdict(text: string): Verdict | null {
  for (const line of text.split('\n').reverse()) {
    const json = line.match(/\{.*\}/)?.[0];
    if (!json) continue;
    try {
      const v = JSON.parse(json);
      if (v?.verdict === 'pass' || v?.verdict === 'retry') return { verdict: v.verdict, message: String(v.message ?? '') };
    } catch { /* not the verdict line */ }
  }
  return null;
}
