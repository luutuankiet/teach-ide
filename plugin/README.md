# teach-ide plugin for Claude Code

This plugin works with the [teach-ide extension](https://github.com/luutuankiet/teach-ide) for VS Code and VSCodium.
It lets Claude Code write small code exercises for you, watch you solve them, and point at code with links that open in
your editor.

## Install

```
claude plugin marketplace add luutuankiet/teach-ide
claude plugin install teach-ide@teach-ide
```

The extension's chat pane brings its own copy of this plugin, so chats there work without the install. Install it to use the
skills in your other terminals too. With both copies present, each hook still answers once.

The hooks need `node`. In the chat pane they fall back to the one inside VS Code. In a plain terminal without `node` they
stay silent. Tested on Linux; macOS and WSL are expected to work but are untested.

## The two skills

| skill | what it does | how to start it |
|---|---|---|
| teach-ide | turns a concept or a design choice into a few small exercises, with a check for each | ask for an exercise |
| pair-programming | tells Claude what changed on disk between its steps, so you never paste your edits | `/pair-programming on` |

New exercises go to one folder for all your projects, `~/dev/exercises`. To change it, set `exercises.home` in
`~/.config/gh-md-editor/settings.json`; [gh-md-editor](https://github.com/luutuankiet/gh-md-editor) reads the same setting,
but you do not need it. Exercises already in a project's `tmp/` stay there and are still found.

Ask where you stand and Claude runs `teach brief --skills` (every skill, with its exercises) or `teach brief --node ID`
(the evidence for one topic or skill).

## What the hooks do

- **Links.** In the extension's chat pane and in the editor's own terminals, a file path, a file name or a symbol in a reply
  becomes a link that opens in the editor. A terminal that was in use before the extension was installed has no links: open
  a new one. Nothing changes in terminals outside the editor.
- **Exercise context.** A chat about an exercise starts with the instructions of the repository the exercise was made for:
  its `CLAUDE.md` files and rules, cut at about 9,900 characters.
  A chat opened to talk about a check resumes that check, and is told that the check is over and how to save a new verdict.
- **Pair programming.** On from the start in exercise chats, off during a check and in a chat about it. Everywhere else it waits for you:
  while it is off, a tool call costs a few milliseconds, because Node.js is not started.

## Turn things off

| to stop | do this |
|---|---|
| pair programming in one chat | `/pair-programming off` |
| the installed copy | `claude plugin disable teach-ide@teach-ide` |
| the copy in the chat pane | disable the teach-ide extension |

## Good to know

- Claude Code shows one plugin's version of a reply. If another plugin also changes how replies look, it can hide these links.
- The older `context-lab` plugin has its own pair programming. With both installed, only the
  older one answers, so you get one report. This does not cover a `context-lab` loaded with `--plugin-dir`: then both answer.
