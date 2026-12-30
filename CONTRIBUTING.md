# Contributing

Bug reports and pull requests are welcome. For a larger change, please [open an issue](https://github.com/luutuankiet/teach-ide/issues) first.

## Set up

You need Linux and Node 22 or newer.

```sh
cd extension
npm ci
npm run check
npm test
npm run package
```

`npm run package` writes `teach-ide.vsix`. Install it with **Extensions: Install from VSIX** in the editor.

For a change in `plugin/`, also run its tests from the top folder:

```sh
node --test plugin/tests/*.test.mjs plugin/skills/teach-ide/scripts/*.test.mjs
```

## Find your way

[AGENTS.md](AGENTS.md) has the layout and the rules, for people and agents. [docs/README.md](docs/README.md) lists the pages: where things live, known traps and past decisions.

## Before you open a pull request

- **Did something on screen change?** Pictures from before and after help a lot. [One command](docs/reference/ui-screenshots.md) takes them. They are welcome, not required.
- **Did you change a page in `docs/`?** Run `bash scripts/gen-docs-index.sh` and commit the result. CI checks this.
- **Is anything private in it?** Look for names, paths and accounts, in pictures too.

Only maintainers release. The steps are in [releasing.md](docs/reference/releasing.md).
