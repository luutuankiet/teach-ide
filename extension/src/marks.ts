// Ticks for the walkthrough: each finished step has a key the walkthrough listens to.
import * as vscode from 'vscode';

const WALKTHROUGH = 'luutuankiet.teach-ide#setup';
const SAVED = 'marks';
const STEPS_LOAD = 2000;
const KEPT = ['chatStarted', 'linkOpened', 'textCopied']; // done once is done for good; the rest is looked up again
const marks = new Map<string, boolean>();
let saved: vscode.Memento | undefined;
let opening = false;

const send = (key: string, value: boolean) => vscode.commands.executeCommand('setContext', `teachIde.${key}`, value);

export function loadMarks(state: vscode.Memento) {
  saved = state;
  for (const key of state.get<string[]>(SAVED, [])) void mark(key);
}

export async function mark(key: string, value = true) {
  marks.set(key, value);
  if (!opening) await send(key, value);
  const kept = saved?.get<string[]>(SAVED, []) ?? [];
  if (value && KEPT.includes(key) && !kept.includes(key)) await saved?.update(SAVED, [...kept, key]);
}

/** The editor ticks a step only when its key turns true after the walkthrough was loaded, so the keys are set again. */
export async function openWalkthrough() {
  opening = true; // a key that turns true meanwhile would be missed as well
  try {
    await Promise.all([...marks.keys()].map((key) => send(key, false)));
    await vscode.commands.executeCommand('workbench.action.openWalkthrough', WALKTHROUGH, false);
    await new Promise((done) => setTimeout(done, STEPS_LOAD)); // the command is over before the steps are loaded
  } finally { opening = false; }
  await Promise.all([...marks].map(([key, value]) => send(key, value)));
}
