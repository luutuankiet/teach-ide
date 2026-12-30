---
title: Files shared with gh-md-editor
summary: which folders, files and settings both products read, and the two source files never to edit here
verified: 2026-12-30
---

# Files shared with gh-md-editor

teach-ide and [gh-md-editor](https://github.com/luutuankiet/gh-md-editor) read the same exercises and roadmaps on one computer. A format change must land in both. Its side is described in [teach-ide-extension.md](https://github.com/luutuankiet/gh-md-editor/blob/main/docs/reference/teach-ide-extension.md).

## Two copied files

`extension/src/lib/exercise-scan.mjs` and `extension/src/lib/exercise-attempts.mjs` are byte-for-byte copies of the files with those names in gh-md-editor's `server/`. **Never edit them here.** Change them there, then copy them again. No test compares them, so an edit here would go unnoticed until the two products list different exercises.

## The copied map code

`extension/src/lib/web/` holds files copied from gh-md-editor, in the folder layout they have there. `copies.json` in that folder records the commit of each file, its checksum and, for a file changed here, what was changed and why. `npm test` fails when a copy was edited without being recorded.

- Copy or update: `node web-copies.mjs copy <gh-md-editor folder> <ref> <path>...`. A file changed here is not overwritten: the command shows what is new in gh-md-editor, to bring over by hand.
- After an edit here: `node web-copies.mjs record <path> "<reason>"`.

## In an exercise, `teaching-exercises/<topic>/<exercise>/`

| file | meaning |
|---|---|
| `README.md` | an `Entrypoint: <file>` line names the file to open; without it, the first `ex.*` file |
| `.grade/attempts.jsonl` | one JSON row per event: `graded`, `manual-complete`, `reopened`, `chat-deleted` |
| `.grade/root.json` | the repository the exercise was made for |

## In `~/.config/gh-md-editor/`

`settings.json` (with the shared exercise folder), `exercises/`, `exercise-moves/moved.json`, `roadmaps/` and `map/`. `XDG_CONFIG_HOME` moves this folder. `GH_MD_EDITOR_HOME` replaces it with `$GH_MD_EDITOR_HOME/config`. The extension only reads roadmaps. In `map/`, `focus.json` holds focus sessions, `state.json` holds pins, view settings and the learner's corrections, and `guesses.json` holds guessed links; teach-ide only reads them, with the checks in `plugin/skills/teach-ide/scripts/map-files.mjs`, which must match those of gh-md-editor.

## Hooks of both products

Chats set `GMD_EXERCISE_CONTEXT=1`. gh-md-editor's own hook goes quiet when it sees it, so the exercise context is given once.
