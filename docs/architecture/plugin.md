---
title: The Claude Code plugin and its hooks
covers: which hook runs when, why a hook stayed silent, and where the exercise and pair programming skills live
verified: 2026-12-30
---

# The plugin

`plugin/skills/` holds two skills, `teach-ide` and `pair-programming`. `plugin/hooks/hooks.json` starts every hook through `plugin/hooks/run.sh <mode>`.

| event | mode | code in `plugin/hooks/` |
|---|---|---|
| `SessionStart` | `exercise` | `exercise-context.mjs` gives an exercise chat the instructions of the repository it was made for |
| `SessionStart`, `UserPromptSubmit`, `SessionEnd` | `pair` | `pair-programming.mjs` |
| `PreToolUse`, `PostToolUse` | `tool` | `pair-programming.mjs`, only when there is work |
| `MessageDisplay` | `links` | `links.mjs` turns file names in replies into links |

`pair-programming-lsp.mjs` is not a hook. It is a helper process, one per language server. `exercise-root.mjs` is the only plugin code that knows `.grade/root.json` and `moved.json`.

## Why a hook may say nothing

`run.sh` decides before Node starts, so an idle hook costs a few milliseconds. It is silent by design when:

- there is no Node to run it. It tries `node`, then the editor's own runtime, and discards error output;
- the mode is `links` and `TEACH_IDE_LINK_BASE` is not set. The extension sets it in its chats and in the editor's terminals;
- the mode is `tool` and no session has pair programming on.

To see an error, run the `.mjs` file with `node` yourself and give it the event as JSON on standard input.

Claude Code replaces hook text above 10,000 characters with a file path and a preview ([hooks reference](https://code.claude.com/docs/en/hooks)), so `exercise-context.mjs` cuts its own text below that.
