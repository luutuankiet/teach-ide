# Documentation

Every page here is written for a maintainer six months from now who opened
exactly this file from a search result and has nothing else loaded.

This index is generated. Run `scripts/gen-docs-index.sh` after adding or
renaming a page; `--check` fails if it is stale.

<!-- BEGIN GENERATED INDEX -- edit the pages, not this block -->

## Where things live

One page per area of the system. Read before going looking for where
something is implemented.

| page | covers | verified |
|---|---|---|
| [The extension](architecture/extension.md) | which file starts chats, draws the pane, lists exercises, runs a check or shows its result | 2026-12-31 |
| [The Claude Code plugin and its hooks](architecture/plugin.md) | which hook runs when, why a hook stayed silent, and where the exercise and pair programming skills live | 2026-12-30 |
| [Tests and the editor harness](architecture/tests.md) | how to run or write a test that clicks in a real editor or in a page of the exercise home, and which tests CI does not run | 2026-12-31 |

## Traps

Failure modes that produce no error message, indexed by the symptom you
would observe. Read before debugging behaviour that is wrong but not
crashing.

| symptom | page | area | verified |
|---|---|---|---|
| an exercise made while the editor is open does not update in the list after a check | [ATTEMPT_IN_A_NEW_FOLDER_NEVER_SHOWS](traps/ATTEMPT_IN_A_NEW_FOLDER_NEVER_SHOWS.md) | extension, file watching | 2026-12-30 |
| file names in Claude's replies are links in some messages and plain text in others | [FILE_LINKS_VANISH_WITH_ANOTHER_PLUGIN](traps/FILE_LINKS_VANISH_WITH_ANOTHER_PLUGIN.md) | plugin, links hook | 2026-12-30 |
| the result of a check opens in a tab or as a notification instead of the pop-up | [RESULT_OPENS_IN_A_TAB](traps/RESULT_OPENS_IN_A_TAB.md) | extension, result page | 2026-12-30 |
| the Check solution text in the editor title bar cannot be made green | [TITLE_BAR_BUTTON_HAS_NO_COLOUR](traps/TITLE_BAR_BUTTON_HAS_NO_COLOUR.md) | extension, check button | 2026-12-30 |

## Reference

Simply true, and expensive to re-derive.

| page | summary | verified |
|---|---|---|
| [Releasing](reference/releasing.md) | the screenshots, README updates and version numbers a release needs before its tag is pushed | 2026-12-30 |
| [Files shared with gh-md-editor](reference/shared-formats.md) | which folders, files and settings both products read, who writes the map files, and the two source files never to edit here | 2026-12-30 |
| [Screenshots of the interface](reference/ui-screenshots.md) | how to photograph the real editor without a screen, as evidence for a change | 2026-12-30 |

## Decisions

Why the repo is the way it is. A merged decision is immutable -- supersede
it with a new one rather than editing it.

- [Maintainer context lives in the repo, and CI checks its index](adr/0001-maintainer-context-lives-in-the-repo.md)

<!-- END GENERATED INDEX -->
