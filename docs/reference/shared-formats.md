---
title: Files shared with gh-md-editor
summary: which folders, files and settings both products read, who writes the map files, and the two source files never to edit here
verified: 2027-01-01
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
| `.grade/lesson.json` | the exercise's card; `entry` names the file to open, relative to the exercise folder |
| the file to open | the comment at its top is the task, under the headings `Story`, `Goal`, `Read first` and `In your codebase` |
| `README.md` | only in older exercises: the task, and an `Entrypoint: <file>` line that names the file to open |
| `.grade/attempts.jsonl` | one JSON row per event: `graded`, `manual-complete`, `reopened`, `chat-deleted` |
| `.grade/root.json` | the repository the exercise was made for |

**Which file opens**, first match wins: `entry` in the card, if that file exists inside the exercise folder; the README's `Entrypoint:` line, with the same condition; the first `ex.*` file; the first visible file that is not the README. The code is `extension/src/lib/web/server/exercise-entry.mjs`, a copy from gh-md-editor.

## In `~/.config/gh-md-editor/`

`settings.json` (with the shared exercise folder), `exercises/`, `exercise-moves/moved.json`, `roadmaps/` and `map/`. `XDG_CONFIG_HOME` moves this folder. `GH_MD_EDITOR_HOME` replaces it with `$GH_MD_EDITOR_HOME/config`. The extension only reads roadmaps. In `map/`, `focus.json` holds focus sessions, `state.json` holds pins, view settings and the learner's corrections, and `guesses.json` holds guessed links; both products check them with the same rules, here in `plugin/skills/teach-ide/scripts/map-files.mjs`, which must match those of gh-md-editor.

## Who writes `map/`

| file | teach-ide | gh-md-editor |
|---|---|---|
| `state.json` | pins and view settings, in `extension/src/home/map-writer.ts` | the same, and corrections |
| `focus.json` | focus sessions, in `extension/src/home/focus-writer.ts` | the same |
| `guesses.json` | never | its `guesses` command, and sync |
| `sync.json` | only read, to refuse the save described below | its sync |
| `pomodoro-*` | never read or written | its timer |

- **One lock.** Each writer makes `<file>.lock`, reads the file again, changes only its own keys and renames a temporary file over it. A lock is dead after 3 seconds and a writer waits 6. `extension/src/home/map-lock.ts` is a copy of `locked()` in gh-md-editor's `server/map-data.mjs`: change both or neither.
- **A stale change is refused.** A change to a session carries the `updatedAt` it was read with. Notes have their own time, `notesAt`, and do not move `updatedAt`.
- **What we cannot read stays.** Unknown fields and sessions are kept. A file that is broken as a whole is reported and never written over. Never save what `homeData()` returns: it leaves out bad sessions.
- **Sync finds our changes by the time of the file.** A running gh-md-editor server looks every 60 seconds and sends what differs. Its open pages are not told, so they show the old value until they load again.
- **A missing `focus.json` is dangerous while sync is on.** The server puts it back at its next look. A session saved before that, by either product, makes a file without the other sessions, and sync then deletes those on every computer. The extension therefore refuses to make a missing file while `sync.json` still lists entries for it.

## Hooks of both products

Chats set `GMD_EXERCISE_CONTEXT=1`. gh-md-editor's own hook goes quiet when it sees it, so the exercise context is given once.
