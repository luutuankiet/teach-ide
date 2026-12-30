---
name: repo-maintenance
description: This repo's catalogue of traps, which are failures that produce no error and are found by symptom, plus its reference pages and decision records. Use before debugging behaviour that is wrong but not crashing, before editing shared file formats, before adding a page to docs/, and after debugging something that cost more than an hour.
---

# Traps in this repo

**Before you debug something that misbehaves without an error, scan this table for the symptom.** Then open that one page. Each page stands on its own.

<!-- BEGIN GENERATED INDEX -- edit the pages, not this block -->

## Traps

Failure modes that produce no error message, indexed by the symptom you
would observe. Read before debugging behaviour that is wrong but not
crashing.

| symptom | page | area | verified |
|---|---|---|---|
| an exercise made while the editor is open does not update in the list after a check | [ATTEMPT_IN_A_NEW_FOLDER_NEVER_SHOWS](../../../docs/traps/ATTEMPT_IN_A_NEW_FOLDER_NEVER_SHOWS.md) | extension, file watching | 2026-12-30 |
| file names in Claude's replies are links in some messages and plain text in others | [FILE_LINKS_VANISH_WITH_ANOTHER_PLUGIN](../../../docs/traps/FILE_LINKS_VANISH_WITH_ANOTHER_PLUGIN.md) | plugin, links hook | 2026-12-30 |
| the result of a check opens in a tab or as a notification instead of the pop-up | [RESULT_OPENS_IN_A_TAB](../../../docs/traps/RESULT_OPENS_IN_A_TAB.md) | extension, result page | 2026-12-30 |
| the Check solution text in the editor title bar cannot be made green | [TITLE_BAR_BUTTON_HAS_NO_COLOUR](../../../docs/traps/TITLE_BAR_BUTTON_HAS_NO_COLOUR.md) | extension, check button | 2026-12-30 |

## Reference

Simply true, and expensive to re-derive.

| page | summary | verified |
|---|---|---|
| [Releasing](../../../docs/reference/releasing.md) | the screenshots, README updates and version numbers a release needs before its tag is pushed | 2026-12-30 |
| [Files shared with gh-md-editor](../../../docs/reference/shared-formats.md) | which folders, files and settings both products read, who writes the map files, and the two source files never to edit here | 2026-12-30 |
| [Screenshots of the interface](../../../docs/reference/ui-screenshots.md) | how to photograph the real editor without a screen, as evidence for a change | 2026-12-30 |

## Decisions

Why the repo is the way it is. A merged decision is immutable -- supersede
it with a new one rather than editing it.

- [Maintainer context lives in the repo, and CI checks its index](../../../docs/adr/0001-maintainer-context-lives-in-the-repo.md)

<!-- END GENERATED INDEX -->

The same tables are in [docs/README.md](../../../docs/README.md).

## Add a trap

Write one when a sentence from someone else would have saved you real time. All three must hold:

1. **It has a symptom.** A fact without one is a reference page.
2. **Nothing cheaper catches it.** Stop at the first that works:

   | way | use it when | in this repo |
   |---|---|---|
   | type error | the types can express the mistake | `npm run check` in `extension/` |
   | test | the behaviour can be asserted | `npm test` in `extension/`; `node --test` for the plugin |
   | comment | one line is the only place to get it wrong | common here; see the top of `plugin/hooks/links.mjs` |
   | page | it can go wrong in several files, or in one not written yet | the table above |

3. **It is not in the table yet.** If it is, extend that page.

Then:

- Name the file after the symptom, in `SCREAMING_SNAKE.md`. Never rename it, because comments and commits quote the name.
- `symptom:` is what a stuck person would search for. Use the exact console text if there is any.
- Give the symptom first, then the mechanism, the fix, and how to verify it.
- Say what each claim rests on: a test, a measurement, official documentation, or only an observation. A code comment is not proof.
- Say what is deliberate, and why.
- Set `verified:` to the day you checked it in running code.
- Run `bash scripts/gen-docs-index.sh`. It overwrites the table above.

If the cause is gone, delete the page and say so in the commit message.

## Other pages

| folder | what belongs there | frontmatter |
|---|---|---|
| `docs/traps/` | it has a symptom | `symptom`, `area`, `verified` |
| `docs/architecture/` | where behaviour lives, one page per area | `title`, `covers`, `verified` |
| `docs/reference/` | true, no symptom, costly to work out again | `title`, `summary`, `verified` |
| `docs/adr/` | why the repo is the way it is | none; the heading is the entry |

A decision record is `docs/adr/NNNN-short-name.md`. Write one only for a choice that is hard to reverse, surprising without context and a real trade-off. A few sentences are enough. Never change a merged record; add a new one that names it.

For a full check of these docs, use the `repo-context-audit` skill in this folder.
