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
| Check solution button | `check-button.ts`, with its states in `exercise-file.ts` |
| running a check | `grade.ts`: one `claude -p` run in the exercise folder; `parseVerdict` in `claude-args.ts` reads the last JSON line with a verdict |
| showing the result | `result.ts` opens it, `result-page.ts` and `webview/result.ts` draw it |
| the help page | `help.ts` opens it; its words and the commands it may run are in `help-page.ts`; `webview/help.ts` runs in it |
| first run and walkthrough | `setup.ts`, `marks.ts` |

## Easy to miss

- **The extension runs plugin code.** It imports `exercise-place.mjs` and `learner-core.mjs` from `plugin/skills/teach-ide/scripts/`. A change there changes both products.
- **The plugin is inside the package.** `build.mjs` copies `plugin/` to `dist/plugin` without its tests. Chats load that copy with `--plugin-dir`.
- **`.vscodeignore` is an allow list.** It excludes everything, then names what ships. A new shipped file outside `dist/` and `media/` needs a line there.
- **Files without editor code** say so in their first comment. Keep them free of `vscode` imports: that is what lets `npm test` run them in plain Node.
