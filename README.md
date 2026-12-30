# teach-ide

teach-ide is an extension for VS Code and VSCodium that helps you learn while you work with [Claude Code](https://code.claude.com/docs/en/overview).

Claude can write code faster than you can understand it. When you meet something you are not sure about, ask for a small exercise on it. You solve it in your own editor, Claude checks your answer, and you can talk about the result in a chat beside your code.

![The exercise list and the Files view on the left, an exercise in the middle and a Claude Code chat on the right](docs/images/overview.png)

## What you get

- **Practice what you just met.** Ask for an exercise about a topic, or about a choice in the code you are working on. It appears in the list on the left, with instructions and a file to complete.
- **Work on one thing at a time.** Click an exercise and the window reopens with only that exercise. The Files view under the list shows its files and hides the solution. "Back to" at the top of the list returns to your project. To stay in the same window, set `teachIde.reopenWindow` to `false`.
- **Know if you got it.** Press **Check solution**, above your file or at the bottom right. Claude reads your work, and a page opens with "Passed" or "Almost there" and a short message that says why. A pass comes with confetti. If you prefer a small notification, set `teachIde.resultDisplay` to `notification`.
- **Ask about the result.** Press "Chat about it" to go on from the check, or open a chat about any exercise at any time. If you fix your code while you talk, ask Claude to record a new verdict.
- **Stop pasting your edits.** In exercise chats, Claude is told what changed in your files between its steps.
- **Keep Claude beside your code.** The chat pane on the right runs Claude Code itself. Use it for exercises or for any other work.
- **Go straight to the code.** File names in a reply are links. A click opens the file in the editor, at the right line when there is one.
- **Copy without a fight.** Highlight text in the chat and press **Copy** on the card.
- **Read at the size you like.** Buttons beside the chat zoom the text, scroll up and down, and jump to the newest message.
- **Close the window without losing the chat.** With tmux, chats keep running. Without it, you can resume them later.
- **See what to learn next.** Your learning roadmaps show in the left panel. The list is read-only; ask Claude in a chat to change one.

![The exercise list with a row that leads back to the project, the Files view under it, and the exercise file open beside them](docs/images/files.png)

![The result page after a check: Passed, a short message from Claude, and confetti](docs/images/verdict.png)

![A learning roadmap in the left panel](docs/images/roadmap.png)

## Set up

### 1. Install Claude Code

Follow the [Claude Code install guide](https://code.claude.com/docs/en/setup). Then run `claude` once in a terminal and sign in.

### 2. Install the extension

Search for `teach-ide` in the Extensions view, or use a terminal:

```
code --install-extension luutuankiet.teach-ide
codium --install-extension luutuankiet.teach-ide
```

Use the first line for VS Code and the second for VSCodium. You can also download the `.vsix` file from the [releases page](https://github.com/luutuankiet/teach-ide/releases) and run "Extensions: Install from VSIX...".

The left panel opens by itself the first time only. After that, click the teach-ide icon in the bar on the left.

### 3. Follow the guide

Open a folder you trust. Press `Ctrl+Shift+P` and run **Set up teach-ide**. The guide has a button for each step and ticks the steps you have done.

![The setup guide](docs/images/walkthrough.png)

### 4. Install the plugin for your other terminals

Chats in the pane already have the plugin. Install it if you also want to ask for exercises in other terminals. The extension asks you once. To do it yourself, run:

```
claude plugin install teach-ide --marketplace luutuankiet/teach-ide
```

The extension never edits your `~/.claude/settings.json`. The [plugin README](plugin/README.md) explains what the plugin does and how to turn it off.

### 5. Try links and copying

Run **Try links and copying**. It opens a sample in the chat pane, without starting Claude.

- **Links:** click the file name. The file opens at the right line.
- **Copying:** drag over some text, then press **Copy** on the card.

Claude Code may print "copied N chars" as soon as you highlight. Your clipboard is filled only after you press **Copy** on the card.

![The card that copies highlighted text](docs/images/copy-card.png)

Links also work when you run `claude` in the editor's own terminal, once the plugin from step 4 is installed. Hold Ctrl (Cmd on a Mac) and click. The editor asks "Allow 'teach-ide' extension to open this URI?": press **Open**, and tick **Do not ask me again for this extension** to be asked only once. A terminal you were already using when you installed teach-ide has no links: open a new one.

Highlight to copy works only in the chat pane. Terminals outside the editor stay as they are.

### 6. Make a first exercise

Run **Make a first exercise** and type what you want to learn. You can also ask in any chat: "use the teach-ide skill to build an exercise about Python generators".

Stuck, or not sure what to do? Run **How exercises work**, or press the question mark above the list.

### Check my setup

Run **Check my setup** at any time. It lists each part as OK, optional or to do. Select a line that is not OK to get help with it.

## Requirements

| what | details |
|---|---|
| editor | desktop VS Code or VSCodium, 1.106 or newer. Tested with VS Code 1.151 and VSCodium 1.143. Browser versions do not work. |
| system | Linux is tested. WSL and macOS are not tested. Windows without WSL is not supported. |
| Claude Code | installed and signed in. Checks and chats use your own Claude account and count toward its usage. |
| tmux | optional. Keeps chats running after you close the window. File links in those chats need tmux 3.4 or newer. |
| exercise language | what the exercise needs to run, for example `python3`. |

Remote-SSH works: it is tested from Linux to a Linux server. Install the extension in the remote window, and have Claude Code and `tmux` on the server.

## Good to know

- Chats and checks start only in a folder you trust.
- A check lets Claude read files and run commands in the exercise without asking you each time. Check only exercises you trust.
- Stopping a chat about a checked result also deletes its transcript. Other chats keep theirs.

## Troubleshooting

| what you see | what to do |
|---|---|
| Claude Code is not found | Run **Check my setup**. If `claude` is in an unusual place, put its path in the setting `teachIde.claudePath`. |
| Claude Code is too old | Run `claude update`. |
| "Not checked" after pressing Check solution | Run `claude` in a terminal and check that you are signed in, then check again. |
| No teach-ide panel in a new folder | Click the teach-ide icon in the bar on the left. |
| No chat pane on the right | Run **New chat**. |
| No exercises in the list | The list shows exercises inside the open folder, and those in the shared folder made for it. With no folder open it shows the whole shared folder. Open the right project, or run **teach-ide: Choose Exercise Folder** to see which shared folder is used. |
| File names are not links | Links work in the chat pane and in the editor's own terminals, not in terminals outside the editor. In a terminal, install the plugin (step 4), and open a new terminal if this one is older than teach-ide. In chats kept by tmux they need tmux 3.4 or newer. |
| Highlighted text is not on the clipboard | Press **Copy** on the card. |
| Chats stop when the editor closes | Install tmux. A stopped chat stays in the list, and you can resume it. |

Something else? [Open an issue](https://github.com/luutuankiet/teach-ide/issues).

teach-ide grew out of the server mode of [gh-md-editor](https://github.com/luutuankiet/gh-md-editor), a self-hosted code and markdown IDE in the browser.

## License

[MIT](LICENSE)
