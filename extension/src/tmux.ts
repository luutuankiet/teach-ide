// Chats as sessions on a tmux server of our own, so they outlive the window.
// What a chat is lives in tmux options (@ti_*), so nothing is lost on restart.
import { cleanEnv, type Kind } from './claude-args';
import { findProgram, run, setting } from './claude';

const BASE = ['-u', '-L', process.env.TEACH_IDE_TMUX_SOCKET || 'teach-ide', '-f', '/dev/null'];
const SEP = '|_|';
export interface TmuxChat { sessionId: string; kind: Kind; cwd: string; exercise?: string; title: string }

export const tooOld = (version: string) => { const m = version.match(/(\d+)\.(\d+)/); return !!m && Number(m[1]) * 100 + Number(m[2]) < 304; };

let bin: string | null = null;
export async function findTmux(): Promise<string | null> {
  if (!setting<boolean>('tmux')) return null;
  if (bin) return bin;
  const file = await findProgram('tmux');
  if (!file || tooOld((await run(file, ['-V'])).out)) return null;
  return (bin = file);
}
const tmux = async (...args: string[]) => { const file = await findTmux(); return file ? run(file, [...BASE, ...args]) : { ok: false, out: '', err: 'no tmux' }; };

export async function listTmux(): Promise<TmuxChat[]> {
  const fields = ['session_name', '@ti_kind', 'session_path', '@ti_exercise', '@ti_title'];
  const { out } = await tmux('list-sessions', '-F', fields.map((f) => `#{${f}}`).join(SEP));
  return out.split('\n').map((l) => l.split(SEP)).filter((r) => r.length === 5 && r[1])
    .map(([sessionId, kind, cwd, exercise, title]) => ({ sessionId, kind: kind as Kind, cwd, exercise: exercise || undefined, title }));
}

export async function startTmux(chat: TmuxChat, env: Record<string, string>, argv: string[], cols: number, rows: number): Promise<string | null> {
  const s = chat.sessionId;
  // tmux reads a final `;` as the end of its own command.
  const safe = (text: string) => text.replace(/;$/, '\\;');
  const set = (...args: string[]) => [';', 'set-option', ...args];
  const { ok, err } = await tmux(
    'new-session', '-d', '-s', s, '-x', String(cols), '-y', String(rows), '-c', chat.cwd,
    ...Object.entries({ ...env, COLORTERM: 'truecolor' }).flatMap(([k, v]) => ['-e', safe(`${k}=${v}`)]), ...argv.map(safe),
    ...set('-g', 'mouse', 'on'), ...set('-g', 'status', 'off'), ...set('-s', 'escape-time', '0'), ...set('-s', 'set-clipboard', 'on'),
    ...set('-g', 'default-terminal', 'tmux-256color'), ...set('-g', 'history-limit', '20000'), ...set('-g', 'focus-events', 'on'), ...set('-g', 'allow-passthrough', 'on'),
    ...set('-t', s, '@ti_kind', chat.kind), ...set('-t', s, '@ti_exercise', safe(chat.exercise ?? '')), ...set('-t', s, '@ti_title', safe(chat.title)),
  );
  return ok ? null : err;
}
export const attachArgs = (s: string) => [...BASE, '-T', 'hyperlinks,clipboard,256,RGB', 'attach-session', '-E', '-t', `=${s}`];
export const tmuxHas = async (s: string) => (await tmux('has-session', '-t', `=${s}`)).ok;
export const killTmux = (s: string) => tmux('kill-session', '-t', `=${s}`);
export type ScrollTo = 'up' | 'down' | 'end';
/** A full screen program scrolls itself, so it gets the key. For any other, tmux holds the history. */
export async function scrollTmux(s: string, to: ScrollTo) {
  const pane = `=${s}:`;
  const [full, inHistory] = (await tmux('display-message', '-p', '-t', pane, '#{alternate_on} #{pane_in_mode}')).out.trim().split(' ');
  if (full === '1') await tmux('send-keys', '-t', pane, { up: 'PPage', down: 'NPage', end: 'C-End' }[to]);
  else if (to === 'up') await tmux('copy-mode', '-e', '-t', pane, ';', 'send-keys', '-t', pane, '-X', 'page-up');
  else if (inHistory === '1') await tmux('send-keys', '-t', pane, '-X', to === 'end' ? 'cancel' : 'page-down');
}
export const clientEnv = () => ({ ...cleanEnv(process.env), TERM: 'xterm-256color' });
