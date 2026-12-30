// The page inside the pane: chat picker, terminal and copy card.
import { FitAddon } from '@xterm/addon-fit';
import { Terminal, type ITheme } from '@xterm/xterm';

declare function acquireVsCodeApi(): { postMessage(message: object): void };
interface Row { id: string; title: string; state: 'running' | 'stopped'; place: 'tmux' | 'pane' | 'editor' }
const SAMPLE = 'sample';
const host = acquireVsCodeApi();
const send = (type: string, more: object = {}) => host.postMessage({ type, ...more });

function make<K extends keyof HTMLElementTagNameMap>(tag: K, id: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.id = id;
  el.textContent = text;
  parent.append(el);
  return el;
}
const button = (id: string, parent: HTMLElement, text: string, click: () => void) => {
  const el = make('button', id, parent, text);
  el.addEventListener('click', click);
  return el;
};

const bar = make('header', 'bar', document.body);
const picker = make('select', 'picker', bar);
picker.setAttribute('aria-label', 'Chat');
button('new', bar, '+ New', () => send('new'));
const stop = button('stop', bar, 'Stop', () => { if (shown) send('stop', { id: shown }); });
const chat = make('main', 'chat', document.body);
const rail = make('div', 'rail', chat); // beside the terminal, so it never covers the conversation
rail.setAttribute('role', 'group');
rail.setAttribute('aria-label', 'Zoom and scroll the chat');
const box = make('div', 'box', chat);
const empty = make('section', 'empty', document.body);
const card = make('aside', 'card', document.body);
card.setAttribute('role', 'dialog');
card.setAttribute('aria-label', 'Copy text');

let rows: Row[] = [];
let shown: string | null = null; // the chat, or the sample, on the page now
let attached: string | null = null; // the chat we asked the extension to draw
let replaying = false;
let mouseY = 0;

const css = (name: string) => getComputedStyle(document.body).getPropertyValue(`--vscode-${name}`).trim() || undefined;
function theme(): ITheme {
  const names = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];
  const colours = names.flatMap((n) => ['', 'bright'].map((b) => [b ? `bright${n[0].toUpperCase()}${n.slice(1)}` : n, css(`terminal-ansi${b && 'Bright'}${n[0].toUpperCase()}${n.slice(1)}`)]));
  return {
    ...Object.fromEntries(colours),
    background: css('terminal-background') ?? css('sideBar-background'),
    foreground: css('terminal-foreground') ?? css('foreground'),
    cursor: css('terminalCursor-foreground') ?? css('foreground'),
    selectionBackground: css('terminal-selectionBackground') ?? css('editor-selectionBackground'),
  };
}
const term = new Terminal({
  allowProposedApi: false, cursorBlink: true, scrollback: 10_000, macOptionIsMeta: true,
  fontFamily: css('editor-font-family') ?? 'monospace', fontSize: parseInt(css('editor-font-size') ?? '13') || 13, theme: theme(),
  linkHandler: { allowNonHttpProtocols: true, activate: (_event, address) => send('link', { data: address }) },
});

// Zoom is the font size of this pane. null follows the editor's font size.
const [FONT_MIN, FONT_MAX] = [8, 24];
let font: number | null = null;
let saving: ReturnType<typeof setTimeout> | undefined;
const editorFont = () => parseInt(css('editor-font-size') ?? '13') || 13;
const ICONS = {
  'zoom-in': 'M10 10l4 4M6.5 2a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9M4.5 6.5h4M6.5 4.5v4',
  'zoom-out': 'M10 10l4 4M6.5 2a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9M4.5 6.5h4',
  up: 'M4 8l4-4l4 4M4 12l4-4l4 4',
  down: 'M4 4l4 4l4-4M4 8l4 4l4-4',
  end: 'M8 2.5v11M4 9.5l4 4l4-4',
};
function railButton(id: string, label: string, click: () => void, icon?: string) {
  const el = button(id, rail, '', click);
  el.addEventListener('click', (e) => { if (e.detail) term.focus(); }); // a mouse click, not the keyboard: type on in the prompt
  el.title = label;
  el.setAttribute('aria-label', label);
  el.addEventListener('mousedown', (e) => e.preventDefault()); // the prompt keeps the keyboard
  if (icon) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('aria-hidden', 'true');
    line.setAttribute('d', icon);
    svg.append(line);
    el.append(svg);
  }
  return el;
}
const zoomIn = railButton('zoom-in', 'Zoom in', () => zoom(1), ICONS['zoom-in']);
const zoomReset = railButton('zoom-reset', 'Reset zoom', () => saveFont(null));
const zoomOut = railButton('zoom-out', 'Zoom out', () => zoom(-1), ICONS['zoom-out']);
make('span', 'rail-gap', rail);
railButton('scroll-up', 'Scroll up', () => scroll('up'), ICONS.up);
railButton('scroll-down', 'Scroll down', () => scroll('down'), ICONS.down);
railButton('scroll-end', 'Jump to the newest message', () => scroll('end'), ICONS.end);

function applyFont() {
  const size = font ?? editorFont();
  zoomIn.disabled = size >= FONT_MAX;
  zoomOut.disabled = size <= FONT_MIN;
  zoomReset.disabled = font === null;
  zoomReset.textContent = `${Math.round((size / editorFont()) * 100)}%`;
  if (term.options.fontSize === size) return;
  term.options.fontSize = size;
  layout();
}
function saveFont(size: number | null) {
  font = size;
  applyFont();
  clearTimeout(saving); // several quick clicks are one change of the setting
  saving = setTimeout(() => { saving = undefined; send('font', { size: font }); }, 300);
}
function zoom(step: 1 | -1) {
  saveFont(Math.min(FONT_MAX, Math.max(FONT_MIN, Math.round(font ?? editorFont()) + step)));
}
function scroll(to: 'up' | 'down' | 'end') {
  // tmux always looks full screen from here, so the extension asks tmux what is running in it.
  if (attached && rows.find((r) => r.id === attached)?.place === 'tmux') send('scroll', { id: attached, to });
  else if (term.buffer.active.type === 'alternate') input({ up: '\x1b[5~', down: '\x1b[6~', end: '\x1b[1;5F' }[to]);
  else if (to === 'end') term.scrollToBottom();
  else term.scrollPages(to === 'up' ? -1 : 1);
}

const fit = new FitAddon();
term.loadAddon(fit);
term.open(box);
new MutationObserver(() => { term.options.theme = theme(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

const input = (data: string) => { if (attached && !replaying) send('input', { id: attached, data }); };
term.onData(input);
term.onBinary(input);
term.attachCustomKeyEventHandler((e) => {
  // The command palette stays the editor's, as it is in the editor's own terminal.
  if (e.key === 'F1' || (e.key.toLowerCase() === 'p' && e.shiftKey && (e.ctrlKey || e.metaKey))) return false;
  const paste = e.key.toLowerCase() === 'v' && (e.ctrlKey || e.metaKey) && !e.altKey;
  const newline = e.key === 'Enter' && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey;
  if (!paste && !newline) return true;
  e.preventDefault();
  e.stopPropagation(); // or the editor pastes a second time
  if (e.type === 'keydown') { if (paste) send('paste'); else input('\x1b\r'); }
  return false;
});

function offerCopy(text: string) {
  if (!text.trim()) return;
  const short = text.trim().replace(/\s+/g, ' ');
  card.replaceChildren();
  make('p', 'card-text', card, short.length > 160 ? `${short.slice(0, 160)}…` : short);
  const actions = make('div', 'card-actions', card);
  button('copy', actions, 'Copy', () => send('copy', { data: text }));
  button('dismiss', actions, 'Close', () => { hideCard(); term.focus(); });
  card.classList.toggle('low', mouseY < document.body.clientHeight / 2); // away from the text just highlighted
  card.classList.add('open');
}
const hideCard = () => card.classList.remove('open');

// A full screen program copies by itself with OSC 52. It may offer text; it may never read the clipboard.
term.parser.registerOscHandler(52, (data) => {
  const body = data.slice(data.indexOf(';') + 1);
  if (replaying || body === '?') return true;
  try { offerCopy(new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0)))); } catch { /* not base64 */ }
  return true;
});
box.addEventListener('mousedown', hideCard, true);
document.addEventListener('mouseup', (e) => { mouseY = e.clientY; }, true);
document.addEventListener('mouseup', () => setTimeout(() => { if (term.hasSelection()) offerCopy(term.getSelection()); }));

function layout() {
  if (!box.clientWidth || !box.clientHeight) return;
  fit.fit();
}
new ResizeObserver(layout).observe(box);
term.onResize(({ cols, rows }) => { if (attached) send('resize', { id: attached, cols, rows }); });

function draw() {
  const row = rows.find((r) => r.id === shown);
  picker.replaceChildren(...rows.map((r) => new Option(r.state === 'stopped' ? `${r.title} (stopped)` : r.title, r.id, false, r.id === shown)));
  if (shown === SAMPLE) picker.add(new Option('Try links and copying', SAMPLE, true, true));
  else if (!row) picker.add(new Option(rows.length ? 'Pick a chat' : 'No chats yet', '', true, true));
  stop.hidden = !row;
  stop.textContent = row?.state === 'stopped' ? 'Remove' : 'Stop';

  const live = shown === SAMPLE || (row?.state === 'running' && row.place !== 'editor');
  document.body.classList.toggle('live', live);
  empty.replaceChildren();
  if (!live) {
    attached = null;
    if (row?.state === 'stopped') {
      make('p', 'note', empty, 'This chat stopped. You can go on where you left it.');
      button('resume', empty, 'Resume', () => send('resume', { id: row.id }));
    } else if (row) {
      make('p', 'note', empty, 'This chat runs in an editor tab, because the pane cannot run a terminal here.');
      button('goto', empty, 'Show the tab', () => send('pick', { id: row.id }));
    } else {
      make('p', 'note', empty, 'Chat with Claude Code beside your files.');
      button('first', empty, 'Start a chat', () => send('new'));
      button('try', empty, 'Try links and copying', () => send('sample'));
      button('setup', empty, 'Set up teach-ide', () => send('setup'));
    }
    return;
  }
  if (row && attached !== row.id) {
    attached = null;
    hideCard();
    layout();
    attached = row.id;
    send('view', { id: row.id, cols: term.cols, rows: term.rows });
    term.focus();
  }
}
picker.addEventListener('change', () => {
  const row = rows.find((r) => r.id === picker.value);
  if (!row) return;
  shown = row.id;
  if (row.state === 'running') send('pick', { id: row.id });
  draw();
});

window.addEventListener('message', ({ data: m }) => {
  if (m.type === 'state') {
    rows = m.chats;
    if (m.current) shown = m.current;
    else if (shown !== SAMPLE && !rows.some((r) => r.id === shown)) shown = null;
    shown ??= rows[0]?.id ?? null;
    draw();
  } else if (m.type === 'font') {
    if (saving) return; // a newer click is on its way
    font = m.size;
    applyFont();
  } else if (m.type === 'sample') {
    shown = SAMPLE;
    attached = null;
    draw();
    layout();
    term.reset();
    term.write(`\x1b[?25l${m.data}`);
  } else if (m.id && m.id !== attached) {
    return;
  } else if (m.type === 'reset') {
    term.reset();
    replaying = true;
    term.write(m.data, () => { replaying = false; });
  } else if (m.type === 'data') term.write(m.data);
  else if (m.type === 'paste') { if (m.data) term.paste(m.data); else input('\x16'); } // no text: maybe a picture, which Claude reads itself
  else if (m.type === 'copied') {
    card.replaceChildren();
    make('p', 'card-text', card, 'Copied');
    term.clearSelection();
    term.focus();
    setTimeout(hideCard, 1200);
  }
});
applyFont();
draw();
send('ready');
