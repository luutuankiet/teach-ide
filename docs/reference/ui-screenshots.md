---
title: Screenshots of the interface
summary: how to photograph the real editor without a screen, as evidence for a change
verified: 2026-12-30
---

# Screenshots of the interface

If your change shows on screen, take a picture before and after, and put both in the pull request. This is a recommendation for people and agents alike, not a gate. Only a release requires pictures; see [releasing.md](releasing.md).

You need Linux, `xvfb-run` and an unpacked VS Code or VSCodium.

```sh
cd extension
npm run package
npm run ui:shot -- <editor folder> after.png [folder to open] ["teach-ide: Command Title"]
```

This opens the packaged extension in a new, empty profile, runs the command if you gave one, saves the picture at double size and closes the editor. The script is `extension/test/ui-shot.ts`.

For a state that needs clicks, a chat or a check, use the end-to-end tests. They take a screenshot folder as an argument. To add a picture, call `shot(file)` on the editor that `openEditor` in `extension/test/editor.ts` returns.

**Open every picture and look at it.** It must show the change, and no private names, paths or accounts. A shell prompt often does.
