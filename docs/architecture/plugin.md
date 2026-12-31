---
title: The Claude Code plugin and its hooks
covers: which hook runs when, why a hook stayed silent, and where the exercise and pair programming skills live
verified: 2026-12-30
---

# The plugin

`plugin/skills/` holds two skills, `teach-ide` and `pair-programming`. `plugin/hooks/hooks.json` starts every hook through `plugin/hooks/run.sh <mode>`.

| event | mode | code in `plugin/hooks/` |
|---|---|---|
| `SessionStart` | `links` | `links.mjs` saves the chat's link address and exercise for its forks |
| `SessionStart` | `exercise` | `exercise-context.mjs` gives an exercise chat the instructions of the repository it was made for |
| `SessionStart`, `UserPromptSubmit`, `SessionEnd` | `pair` | `pair-programming.mjs` |
| `PreToolUse`, `PostToolUse` | `tool` | `pair-programming.mjs`, only when there is work |
| `MessageDisplay` | `links` | `links.mjs` turns file names in replies into links |

`pair-programming-lsp.mjs` is not a hook. It is a helper process, one per language server. `exercise-root.mjs` is the only plugin code that knows `.grade/root.json` and `moved.json`.

## After a fork

`/fork` and the agent view continue a chat in a session of Claude Code's daemon, with a new id and the environment of whichever terminal started the daemon. `chat-values.mjs` is the only code that decides which `TEACH_IDE_LINK_BASE` and `TEACH_IDE_EXERCISE_DIR` count:

- a session started in a terminal uses its own variables and saves them in `teach-ide/chats/` in the cache folder;
- a session of the daemon uses the saved values of the nearest session it continues that has some. Three places name those sessions, and Claude Code does not always write all of them: `state.json` in the job folder, the `derived-from` record of the transcript, and `session_id` in the rows copied from the parent. If there are none, it uses its variables, and the exercise only when the session runs inside it.

`CLAUDE_JOB_DIR` tells the two apart. It is not documented. If Claude Code stops setting it, every session counts as started in a terminal, so new forks lose their links again.

Values that are already saved are safe from that. A session with `CLAUDE_CODE_SESSION_ATTENDED=0` keeps them, and one with `1`, which is a terminal, takes its own variables. If that variable is missing too, a fork keeps what it inherited. A fork resumed in a terminal of another editor window then keeps the links of the first window.

## Why a hook may say nothing

`run.sh` decides before Node starts, so an idle hook costs a few milliseconds. It is silent by design when:

- there is no Node to run it. It tries `node`, then the editor's own runtime, and discards error output;
- the mode is `links` and `TEACH_IDE_LINK_BASE` is not set. The extension sets it in its chats and in the editor's terminals. A session run by Claude Code's daemon goes on when any chat has saved its values;
- the mode is `tool` and no session has pair programming on.

To see an error, run the `.mjs` file with `node` yourself and give it the event as JSON on standard input.

Claude Code replaces hook text above 10,000 characters with a file path and a preview ([hooks reference](https://code.claude.com/docs/en/hooks)), so `exercise-context.mjs` cuts its own text below that.
