// The words and the HTML of the page "How exercises work". No editor code here.
import type { PageFiles } from './result-page.ts';

/** What the copy buttons put on the clipboard. */
export const PHRASES = [
  { when: 'To get an exercise. Change the topic to yours.', say: 'Use the teach-ide skill to build one small exercise about: how Python generators save memory' },
  { when: 'To practise what your current work is based on.', say: 'Use the teach-ide skill to make exercises for the fundamentals behind this task' },
  { when: 'When you are stuck, in the chat about the exercise.', say: 'Give me one small hint, not the solution' },
  { when: 'After a pass, or when you are not sure where to go.', say: 'What should I learn next?' },
];

/** The only commands a button on the page may run. */
export const COMMANDS = {
  'teachIde.firstExercise': 'Make an exercise',
  'teachIde.check': 'Check solution',
  'teachIde.chatAbout': 'Chat about an exercise',
  'teachIde.openReadme': 'Open README',
  'teachIde.checkSetup': 'Check my setup',
  'teachIde.setup': 'Open the setup guide',
};
export type HelpCommand = keyof typeof COMMANDS;
export const isHelpCommand = (id: unknown): id is HelpCommand => typeof id === 'string' && Object.hasOwn(COMMANDS, id);
/** These ask which exercise to use, so they need one. */
export const NEEDS_EXERCISE: HelpCommand[] = ['teachIde.check', 'teachIde.chatAbout', 'teachIde.openReadme'];

// How a click changes the window. The setting is teachIde.reopenWindow.
const REOPEN_NOTE = 'The window then shows that exercise\'s folder; the Back button, or the first row of the list, brings you back.';

const ICONS: Record<string, string> = {
  check: '<path d="M3 8.5l3.5 3.5L13 4.5"/>',
  chat: '<path d="M2 3h12v8H7l-3 3v-3H2z"/>',
  file: '<path d="M4 2h5l3 3v9H4zM9 2v3h3"/>',
  plus: '<path d="M8 3v10M3 8h10"/>',
  folder: '<path d="M2 4h4l1.5 2H14v7H2z"/>',
  refresh: '<path d="M13 8a5 5 0 1 1-1.5-3.5M13 2v3h-3"/>',
  help: '<circle cx="8" cy="8" r="6"/><path d="M6.2 6.3a1.8 1.8 0 1 1 2.6 1.6c-.6.3-.8.6-.8 1.2M8 11v.6"/>',
};
const BUTTONS: [icon: string, name: string, where: string, what: string][] = [
  ['check', 'Check solution', 'Top right of an exercise file, in green at the bottom right, and on the exercise\'s row in the list', 'Claude reads and runs your answer. After "Almost there" the one on the file says "Check again".'],
  ['chat', 'Chat about this exercise', 'On the exercise\'s row in the list', 'Opens a chat with Claude that knows this exercise and your last check.'],
  ['file', 'Open README', 'Right-click the exercise in the list', 'Opens the task: the goal, how to run your code, and what counts as a pass. Without a README, it opens the exercise file at the top, where the task is.'],
  ['plus', 'New chat', 'Top of the chat on the right', 'Starts a chat with Claude about anything.'],
  ['folder', 'Choose Exercise Folder', 'Above the list', 'Changes where new exercises go. The normal place is ~/dev/exercises.'],
  ['refresh', 'Refresh exercises', 'Above the list', 'Looks for exercises again.'],
  ['help', 'How exercises work', 'Above the list, above the chat, and as "Stuck?" at the bottom right while an exercise is open', 'Opens this page.'],
];

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const run = (id: HelpCommand) => `<button data-command="${id}">${COMMANDS[id]}</button>`;
const icon = (name: string) => `<svg viewBox="0 0 16 16" aria-hidden="true">${ICONS[name]}</svg>`;

export function helpPage({ script, style, source, nonce }: PageFiles): string {
  const phrases = PHRASES.map(({ when, say }, n) => `<li><span id="when${n}">${escape(when)}</span><div><q>${escape(say)}</q><button data-copy="${n}" aria-describedby="when${n}">Copy</button></div></li>`).join('');
  const buttons = BUTTONS.map(([picture, name, where, what]) => `<li>${icon(picture)}<div><b>${name}</b><br>${escape(what)}<br><small>${escape(where)}</small></div></li>`).join('');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>How exercises work</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${source}">
<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="${style}"></head>
<body><main>
<h1>How exercises work</h1>
<p>An exercise is a small coding task that Claude makes for you. You solve it here in the editor, and Claude checks your answer.</p>

<h2>The four steps</h2>
<ol class="steps">
<li><b>Ask.</b> Tell Claude what you want to learn. The new exercise appears in the list on the left. ${run('teachIde.firstExercise')}</li>
<li><b>Solve.</b> Click the exercise in the list and write your answer in the file that opens. Its other files are under the list, in <b>Files</b>. ${escape(REOPEN_NOTE)}</li>
<li><b>Check.</b> Press <b>Check solution</b>, at the top right of the file or in green at the bottom right.</li>
<li><b>Go on.</b> "Almost there" comes with a hint: change your answer and press <b>Check again</b>. After "Passed", ask Claude what to learn next.</li>
</ol>

<h2>Stuck on an exercise?</h2>
<ul class="stuck">
<li><b>Read the task again.</b> The goal and what counts as a pass are in the comment at the top of the exercise file, or in the README if the exercise has one. ${run('teachIde.openReadme')}</li>
<li><b>Talk about it.</b> Ask for a hint, or ask about any part you do not understand. ${run('teachIde.chatAbout')}</li>
<li><b>Check it, even half done.</b> You can check as often as you like, and each check tells you what to look at. ${run('teachIde.check')}</li>
<li><b>Nothing happens?</b> See if Claude Code is installed and signed in. ${run('teachIde.checkSetup')}</li>
</ul>

<h2>What to say to Claude</h2>
<p>Copy a line, then paste it into the chat on the right.</p>
<ul class="phrases">${phrases}</ul>

<h2>What each button does</h2>
<p>Buttons in and above the list show while the mouse is over it.</p>
<ul class="buttons">${buttons}</ul>

<footer>New here, or on a new computer? ${run('teachIde.setup')}</footer>
<p id="said" role="status"></p>
</main><script nonce="${nonce}" src="${script}"></script></body></html>`;
}
