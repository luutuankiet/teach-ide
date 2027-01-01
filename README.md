# teach-ide

teach-ide is an extension for VS Code and VSCodium that helps you learn while you work with [Claude Code](https://code.claude.com/docs/en/overview).

Claude can write code faster than you can understand it. When you meet something you are not sure about, ask for a small exercise on it. You solve it in your own editor, Claude checks your answer, and you can talk about the result in a chat beside your code.

![The exercise list and the Files view on the left, an exercise in the middle and a Claude Code chat on the right](docs/images/overview.png)

## What you get

- **Practice what you just met.** Ask for an exercise about a topic, or about a choice in the code you are working on. It appears in the list on the left, as a file to complete.
- **Read the task where you work.** The story, the goal and the links are at the top of the file you edit. To get back there, right-click the exercise and choose **Open README**. Older exercises keep their README.
- **Work on one thing at a time.** Click an exercise and the window reopens with only that exercise. The Files view under the list shows its files and hides the solution. "Back to" at the top of the list returns to your project. To stay in the same window, set `teachIde.reopenWindow` to `false`.
- **Know if you got it.** Press **Check solution**, above your file or at the bottom right. Claude reads your work, and a page opens with "Passed" or "Almost there" and a short message that says why. A pass comes with confetti. If you prefer a small notification, set `teachIde.resultDisplay` to `notification`.
- **Ask about the result.** Press "Chat about it" to go on from the check, or open a chat about any exercise at any time. If you fix your code while you talk, ask Claude to record a new verdict.
- **Stop pasting your edits.** In exercise chats, Claude is told what changed in your files between its steps.
- **Keep Claude beside your code.** The chat pane on the right runs Claude Code itself. Use it for exercises or for any other work.
- **Go straight to the code.** File names in a reply are links. A click opens the file in the editor, at the right line when there is one. This also works after you fork the chat with `/fork`.
- **Open an exercise from the chat.** When Claude suggests an exercise, its title is a link. Click it to open the exercise.
- **Find an exercise by name.** Type its title or its folder name in the search of the exercise home. If no exercise has that folder name, the search says so.
- **Copy without a fight.** Highlight text in the chat and press **Copy** on the card.
- **Read at the size you like.** Buttons beside the chat zoom the text, scroll up and down, and jump to the newest message.
- **Close the window without losing the chat.** With tmux, chats keep running. Without it, you can resume them later.
- **See how far you are.** The exercise home shows your exercises, a map of your skills, your roadmaps and your focus sessions in one tab. See [The exercise home](#the-exercise-home).
- **See what to learn next.** Your learning roadmaps show in the left panel too. The list is read-only; ask Claude in a chat to change one.

![An exercise with its task in the comment at the top of the file, the exercise list with a row that leads back to the project, and the Files view](docs/images/files.png)

![The right-click menu of an exercise in the list, with Open README, while the file is scrolled down to the code](docs/images/open-readme.png)

![The result page after a check: Passed, a short message from Claude, and confetti](docs/images/verdict.png)

![A learning roadmap in the left panel](docs/images/roadmap.png)

## The exercise home

The exercise home is a tab that shows all your exercises and what you have learned. Press `Ctrl+Shift+P` and run **Open Exercise Home**, or point at the exercise list and press the home button above it.

![The Exercises page: progress, the last 26 weeks, and short rows with one topic open and the others closed](docs/images/home-exercises.png)

- **Exercises:** your progress, the last 26 weeks, and every exercise by topic. Right-click one to open it, check it, chat about it, show it on the Map, pick it for a focus session, or mark it as done yourself. With more than 30 exercises in two or more topics, the topics start closed.
- **Map:** your skills and exercises as a map with branches. An orange ring shows the exercise you worked on last. You can drag items to another place, and pick exercises for a focus session.
- **Roadmaps:** the steps of each learning plan, and which ones you have passed.
- **Skills:** a list of skills and how much you have practiced each one. You start with a ready-made list.
- **Focus:** a short list of exercises to work on now, with a name and notes.
- **Search:** press `/` and type a word. It looks through exercises, skills and roadmaps. Right-click a result to show it on the Map.

![The Map page: skills as branches, with flags for the focus session and a ring around the latest exercise](docs/images/home-map.png)

![The Roadmaps page: the steps of a roadmap and the details of one step](docs/images/home-roadmaps.png)

![The Skills page: a list of skills and the details of one skill](docs/images/home-skills.png)

![The Focus page: an active session with its exercises and notes](docs/images/home-focus.png)

![A search for "07-outer-join": a line says that no exercise has that name, and the closest results show their folder names](docs/images/home-search.png)

![A chat that lists two exercises by title, and the exercise "Left join" open beside it after a click on its title](docs/images/exercise-link.png)

The home works offline. Checks and chats need Claude. Everything is saved in files on your computer:

| what | where |
|---|---|
| your tries, and exercises you mark as done | in the exercise's own folder, `.grade/attempts.jsonl` |
| focus sessions, and items you moved on the map | `~/.config/gh-md-editor/map/` |
| roadmaps, which the home only reads | `~/.config/gh-md-editor/roadmaps/` |

If one focus session in the file is damaged, only that session is hidden. The file is left as it is, so nothing is lost.

Roadmaps show only when their files are on this computer. If you use the [gh-md-editor](https://github.com/luutuankiet/gh-md-editor) web IDE, you need version 0.205.0 or newer there. Open its Map once with sync on, so that it saves your roadmaps as files.

The home has no timer, no search by meaning and no cloud sync of its own. You cannot edit roadmaps or skills in it; ask Claude in a chat to change them.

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

## Roadmap

- **Exercises and progress from your other computers.** Today teach-ide knows only the computer it runs on. This waits for someone who needs it: [say so here](https://github.com/luutuankiet/teach-ide/issues/1).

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
