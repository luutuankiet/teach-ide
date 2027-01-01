---
name: codebase-map
description: Where behaviour lives in this repo, one page per area, so you can open the right file instead of searching for it. Use before hunting for where something is implemented, before adding a feature that touches existing behaviour, and when a change seems to need edits in more places than expected.
---

# Where things live

**Pick the area, open that one page, then go straight to the file.** Do not read every page.

<!-- BEGIN GENERATED INDEX -- edit the pages, not this block -->

## Where things live

One page per area of the system. Read before going looking for where
something is implemented.

| page | covers | verified |
|---|---|---|
| [The extension](../../../docs/architecture/extension.md) | which file starts chats, draws the pane, lists exercises, runs a check or shows its result | 2026-12-31 |
| [The Claude Code plugin and its hooks](../../../docs/architecture/plugin.md) | which hook runs when, why a hook stayed silent, and where the exercise and pair programming skills live | 2026-12-30 |
| [Tests and the editor harness](../../../docs/architecture/tests.md) | how to run or write a test that clicks in a real editor or in a page of the exercise home, and which tests CI does not run | 2027-01-01 |

<!-- END GENERATED INDEX -->

The same table is in [docs/README.md](../../../docs/README.md).

## How to read a page

A page names files, not line numbers, because line numbers drift. Search inside the file for the name the page gives. The largest file is `plugin/hooks/pair-programming.mjs`, with more than 1,100 lines, so do not read it from top to bottom.

A page tells you where, not what can go wrong. Failures without an error message are listed by symptom in the `repo-maintenance` skill. Look there before you change file watching, message display or the result page.

## Keep it accurate

- If you worked in an area and its page was right, update `verified:`. If it was wrong, fix it and update the date.
- Add a page when you add an area, not later. Its frontmatter is `title`, `covers` (what someone would be looking for, in their words) and `verified`.
- Then run `bash scripts/gen-docs-index.sh`. It overwrites the table above.
