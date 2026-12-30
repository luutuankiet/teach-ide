---
title: The extension
covers: which file starts chats, draws the pane, lists exercises, runs a check or shows its result
verified: 2026-12-30
---

# The extension

`extension/src/extension.ts` starts two halves. They meet only in `chat-api.ts`, whose `ChatService` is all the exercise half may use of the chat half.

| looking for | file in `extension/src/` |
|---|---|
| start, resume or end a chat | `chats.ts` |
| chats that outlive the window | `tmux.ts`: a tmux server of our own; what a chat is lives in tmux options named `@ti_*` |
| arguments and environment of `claude` | `claude-args.ts`; finding the program is `claude.ts` |
| the pane | `pane.ts` on the editor side, `webview/pane.ts` in the page, `pty.ts` for the terminal |
| opening a clicked file link | `links.ts` reads the address, which is untrusted input; `openFile` in `pane.ts` opens it |
| exercise commands | `register-exercises.ts` |
| reading exercises and roadmaps | `exercises.ts`; which ones are listed is `shared-exercises.ts` |
| the shared exercise folder | `exercise-home.ts` |
| the lists on the left | `tree.ts` |
| the Files view | `files-view.ts`; what it hides, its order and which exercise it follows are in `files.ts` |
| the side bar opening by itself | `show-panel.ts`, with its rule in `files.ts` |
| reopening the window on an exercise, and Back | `exercise-window.ts`; the note one window leaves for the next is `arrival.ts`; `processes.ts` finds terminals that still run a program |
| Check solution button | `check-button.ts`, with its states in `exercise-file.ts` |
| running a check | `grade.ts`: one `claude -p` run in the exercise folder; `parseVerdict` in `claude-args.ts` reads the last JSON line with a verdict |
| showing the result | `result.ts` opens it, `result-page.ts` and `webview/result.ts` draw it |
| the help page | `help.ts` opens it; its words and the commands it may run are in `help-page.ts`; `webview/help.ts` runs in it |
| first run and walkthrough | `setup.ts`, `marks.ts` |

## When the side bar opens by itself

- Opened from the list or the command palette, or the window just reopened on the exercise: always.
- Opened any other way: only for a kept tab in front, and once per exercise per window. An extension cannot ask which view the side bar shows. A single click in Explorer or Search opens a preview tab, so a preview never counts, and neither does any tab when `workbench.editor.enablePreview` is off. A file link in a chat also opens a preview. Making a file in an exercise with Explorer uses up its one time.
- The editor first reports a new tab as opened but not in front, and a moment later as changed and in front. The rule is applied at that second moment, once per opened tab, so keeping a preview tab later (a double click in Explorer) does not count.
- `reveal` with `focus: false` shows it, so the keyboard stays in the editor. `teachIde.showPanel` turns all of this off.

## Easy to miss

- **The extension runs plugin code.** It imports `exercise-place.mjs` and `learner-core.mjs` from `plugin/skills/teach-ide/scripts/`. A change there changes both products.
- **The plugin is inside the package.** `build.mjs` copies `plugin/` to `dist/plugin` without its tests. Chats load that copy with `--plugin-dir`.
- **`.vscodeignore` is an allow list.** It excludes everything, then names what ships. A new shipped file outside `dist/` and `media/` needs a line there.
- **Files without editor code** say so in their first comment. Keep them free of `vscode` imports: that is what lets `npm test` run them in plain Node.
