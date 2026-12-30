---
title: Tests and the editor harness
covers: how to run or write a test that clicks in a real editor, and which tests CI does not run
verified: 2026-12-30
---

# Tests

| tests | run with | in CI |
|---|---|---|
| `extension/test/*.test.ts` | `npm test` in `extension/` | yes |
| `plugin/tests/`, `teach.test.mjs` | `node --test plugin/tests/*.test.mjs plugin/skills/teach-ide/scripts/*.test.mjs` | yes |
| `extension/test/*.e2e.ts` | by hand, see below | **no** |

## The end-to-end tests

They install the packaged `.vsix` in an empty profile and drive the editor with Playwright. They need Linux, `xvfb-run` and an unpacked VS Code or VSCodium. `stub-claude.mjs` stands in for `claude`, so no account is used.

```sh
cd extension && npm run package
node --experimental-strip-types test/pane.e2e.ts <editor folder> teach-ide.vsix <scratch folder> <screenshot folder>
```

| file | covers | extra argument |
|---|---|---|
| `pane.e2e.ts` | the chat pane | |
| `terminal.e2e.ts` | links in the editor's own terminal | |
| `exercises.e2e.ts` | lists, checks, setup | a sample folder with exercises |
| `result.e2e.ts` | the result page and its fallbacks | a sample folder with exercises |
| `help.e2e.ts` | the help page, every way in and its buttons | a sample folder with exercises |
| `files.e2e.ts` | the Files view, and the side bar opening by itself | a sample folder with exercises |

## The harness, `extension/test/editor.ts`

- `openEditor({ app, vsix, dir, workspace, settings, scale, env })` starts the editor under Xvfb. Reuse `dir` to open the same profile again; `vsix` and `settings` apply only when the profile is new.
- `command(title)` runs a palette command. `page` is the Playwright page. `pane()`, `text()`, `see()`, `click()` and `drag()` work on the chat terminal.
- `shot(file)` saves a picture.
- `close()` closes the window as a person does. Killing the editor loses its layout and terminals, so always close it, also after a failure.
- Keep the scratch path short. The editor puts socket files there, and their paths have a length limit.
