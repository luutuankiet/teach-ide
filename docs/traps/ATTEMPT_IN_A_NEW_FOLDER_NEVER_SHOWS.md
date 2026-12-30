---
symptom: "an exercise made while the editor is open does not update in the list after a check"
area: extension, file watching
verified: 2026-12-30
---

# An attempt in a new folder never shows

**Symptom.** An exercise folder is made while the editor runs. Later changes inside it, such as a saved attempt, do not reach the list. After a restart all is well.

**Mechanism.** On Linux the editor's file watcher reports only the first of several nested folders made at once. It never looks inside the rest. `createFileSystemWatcher` gives no error. We measured this with the watcher library inside VS Code and VSCodium, on Linux: six nested folders made at once gave one event, for the first folder. A file saved later in the last one gave none.

**Fix.** `NewFolders` in `extension/src/new-folders.ts` follows each new folder with Node's own `watch`. It starts to watch before it lists the folder, so nothing is missed in between. `exercise-home.ts` and `register-exercises.ts` use it beside the editor's watcher, and `register-exercises.ts` passes each change on to the exercise home, whose own watcher has the same gap. Do the same for any new watcher on folders that can appear later.

**Verify.** `npm test` runs `test/new-folders.test.ts`, which tests `NewFolders` alone. In a real editor, `test/exercises.e2e.ts` has the check "an attempt saved by another program shows up by itself".

**The rule.** An event for a folder says nothing about what is already in it. Watch first, then list.
