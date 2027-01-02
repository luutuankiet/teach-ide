# teach-ide: guide for agents and maintainers

A desktop extension for VS Code and VSCodium (`extension/`) and a Claude Code plugin (`plugin/`), released together under one version. The plugin makes small coding exercises; the extension shows them, checks them and holds the chats.

teach-ide grew out of the server mode of [gh-md-editor](https://github.com/luutuankiet/gh-md-editor), a self-hosted code and markdown IDE in the browser.

## Hard constraints

- **Both products share code.** The extension imports scripts from `plugin/`, and its package holds a copy of the plugin. Test both after a change in `plugin/`.
- **Maintainer files never ship.** `plugin/` reaches users as it is, so keep notes, evidence and agent docs out of it. `extension/.vscodeignore` is an allow list: only what it names is packaged.
- **gh-md-editor reads the same files.** Read [shared-formats.md](docs/reference/shared-formats.md) before you change a file format or `extension/src/lib/`.
- **Exercise features exist twice.** They are here and in the server mode of gh-md-editor. A change to what a reader sees or can do in them is finished only when the other one has it too, or when the release notes say what is left out and why.
- **This repository is public.** No private names, client details, home paths, host names or accounts, in pictures too. Client details are names, people, systems, data, links and ticket numbers. Check commit messages, issues and pull requests as well.

## Releases

**Every release shows its highlights in screenshots, in the release notes and in both READMEs.** This holds for small releases too. `scripts/check-release.mjs` stops a release that has none. Read [docs/reference/releasing.md](docs/reference/releasing.md) before you release.

## Layout

```
extension/src/        the extension; webview/ is the code inside its pages
extension/test/       unit tests, and end-to-end tests in a real editor
plugin/skills/        the teach-ide and pair-programming skills
plugin/hooks/         the Claude Code hooks, all started by run.sh
releases/             release notes
scripts/              the release check and the docs index generator
docs/                 pages for maintainers, and the README pictures
.claude/skills/       skills for work on this repository
```

## Commands

Run the `npm` commands in `extension/`, the others at the top.

| command | what it does |
|---|---|
| `npm run check` | type check |
| `npm test` | the extension's unit tests |
| `npm run package` | builds `teach-ide.vsix` and lists what is in it |
| `npm run ui:shot -- <editor folder> <picture>` | a picture of the packaged extension |
| `node --test plugin/tests/*.test.mjs plugin/skills/teach-ide/scripts/*.test.mjs` | the plugin's tests |
| `bash scripts/gen-docs-index.sh` | rebuilds the docs index; CI fails if it is out of date |

The end-to-end tests do not run in CI. [tests.md](docs/architecture/tests.md) says how to run them.

## Show what you changed

**If a change shows on screen, take a picture before and after.** Use the real editor under Xvfb, driven by Playwright, and look at each picture. [ui-screenshots.md](docs/reference/ui-screenshots.md) has the command. Recommended, not required, except for a release.

<!-- Standard block. Everything above belongs to this project; everything below is
     the standard docs pointer. -->

## Documentation

Indexed in [docs/README.md](docs/README.md).

| where | what | read it |
|---|---|---|
| [architecture/](docs/architecture/) | where behaviour lives, one page per area | before you search for something |
| [traps/](docs/traps/) | failures with no error message | before you debug something wrong that does not crash |
| [reference/](docs/reference/) | facts that are costly to work out again | when you need the detail |
| [adr/](docs/adr/) | why the repo is the way it is | before you change something that looks odd |

## Before you wrap up

1. **Sort it, and expect most of it to go nowhere.** A next action is an issue. A lasting fact that was costly to find is a page. A choice that was hard to reverse, surprising and a real trade-off is a record in `docs/adr/`. Delete status and plans.
2. **A doc is the last resort.** First try a type error, a test, or a comment at the one line that matters.
3. **Check it against running code before you write it, and date the page `verified:`.** If you could not, say what the claim rests on.
4. **Do not rewrite history.** A new decision record replaces an old one and names it. Never rename a trap page; edit its body.

Then run `bash scripts/gen-docs-index.sh`. Never edit an index by hand.
