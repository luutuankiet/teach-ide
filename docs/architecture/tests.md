---
title: Tests and the editor harness
covers: how to run or write a test that clicks in a real editor or in a page of the exercise home, and which tests CI does not run
verified: 2027-01-01
---

# Tests

| tests | run with | in CI |
|---|---|---|
| `extension/test/*.test.ts` | `npm test` in `extension/` | yes |
| `plugin/tests/`, `teach.test.mjs` | `node --test plugin/tests/*.test.mjs plugin/skills/teach-ide/scripts/*.test.mjs` | yes |
| `extension/test/*.e2e.ts` | by hand, see below | **no** |

## The browser tests of the exercise home

They open the built page in headless Chromium, with its real HTML and content rule and a stand-in for the editor (`webview-harness.ts`). They need no editor and no port, so they can run side by side.

```sh
cd extension && npm run build
CHROMIUM_PATH=<chromium> node --experimental-strip-types --no-warnings test/home-search.e2e.ts <screenshot folder>
```

`CHROMIUM_PATH` is only needed when Playwright's own Chromium is not installed. Build again after each change in `webview/`: the tests open `dist/`.

| file | covers |
|---|---|
| `home.e2e.ts` | the frame: navigation, loading, problems, the saved view |
| `map.e2e.ts` | the Map page |
| `home-exercises.e2e.ts` | the exercise list, compared with `teach` |
| `exercise-menu.e2e.ts` | the right-click menu in the list, the search and a focus session, by mouse and keyboard |
| `exercise-path.e2e.ts` | from a found exercise to a saved focus session, by way of the Map |
| `home-focus.e2e.ts` | the Focus page: changes, conflicts and picks |
| `home-roadmaps.e2e.ts` | the Roadmaps and Skills pages, compared with `teach` |
| `home-search.e2e.ts` | the search field, the jump to a result, searching again after new data |

- A page sends `view` by itself 300 ms after a change. A check on the last message must skip it.
- `home-exercises.e2e.ts` has a time limit for 1000 exercises. A busy computer can exceed it; look at the load before you look for a fault.

## The end-to-end tests

These are the other `*.e2e.ts` files. They install the packaged `.vsix` in an empty profile and drive the editor with Playwright. They need Linux, `xvfb-run` and an unpacked VS Code or VSCodium. `stub-claude.mjs` stands in for `claude`, so no account is used.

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
| `one-file.e2e.ts` | an exercise without a README, made by the plugin's own command: its top comment, and Open README | a folder with `ex.py` and `check.py` |
| `files.e2e.ts` | the Files view, and the side bar opening by itself | a sample folder with exercises |
| `home-path-editor.e2e.ts` | the same path in a real editor, up to the saved file; folding topics; the menu in the side bar | |
| `home-editor.e2e.ts` | the exercise home: its pages, database thread, saved files, file watchers, window reload, and a learner without data | |

## The harness, `extension/test/editor.ts`

- `openEditor({ app, vsix, dir, workspace, settings, scale, env })` starts the editor under Xvfb. Reuse `dir` to open the same profile again; `vsix` and `settings` apply only when the profile is new. On a new profile it waits until the extension's first start has shown the chat pane: before that, the exercise list and the walkthrough take the keyboard and close a command list.
- `command(title)` runs a palette command. `page` is the Playwright page. `pane()`, `text()`, `see()`, `click()` and `drag()` work on the chat terminal.
- `shot(file)` saves a picture.
- `close()` closes the window as a person does. Killing the editor loses its layout and terminals, so always close it, also after a failure.
- Keep the scratch path short. The editor puts socket files there, and their paths have a length limit.
