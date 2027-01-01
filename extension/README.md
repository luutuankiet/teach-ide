# teach-ide

Learn while you work with [Claude Code](https://code.claude.com/docs/en/overview). When you meet something you are not sure about, ask for a small exercise on it. Solve it in your own editor, let Claude check your answer, and talk about the result in a chat beside your code.

![The exercise list and the Files view on the left, an exercise in the middle and a Claude Code chat on the right](https://raw.githubusercontent.com/luutuankiet/teach-ide/v0.7.0/docs/images/overview.png)

## What you get

- **Practice what you just met.** Exercises are made for your topic and appear in the list on the left. They live in one shared folder, `~/dev/exercises`; run **teach-ide: Choose Exercise Folder** to change it.
- **Read the task where you work.** The story, the goal and the links are at the top of the file you edit. To get back there, right-click the exercise and choose **Open README**. Older exercises keep their README.
- **Work on one thing at a time.** Click an exercise and the window reopens with only that exercise and its files. "Back to" at the top of the list returns to your project. To stay in the same window, set `teachIde.reopenWindow` to `false`.
- **Know if you got it.** Press **Check solution**. A page opens with "Passed" or "Almost there" and says why. A pass comes with confetti.
- **Keep Claude beside your code.** The chat pane on the right runs Claude Code itself, for exercises or any other work.
- **Go straight to the code.** Click a file name in a reply to open it.
- **Open an exercise from the chat.** When Claude suggests an exercise, its title is a link. Click it to open the exercise.
- **Find an exercise by name.** Type its title or its folder name in the search of the exercise home. If no exercise has that folder name, the search says so.
- **Copy by highlighting.** Highlight text in the chat and press **Copy** on the card.
- **Zoom and scroll with buttons.** They sit beside the chat, and the zoom is kept.
- **Keep your chats.** With tmux they keep running after you close the editor. Without it, you can resume them.
- **See how far you are.** Run **Open Exercise Home** for one tab with your progress, a map of your skills, your roadmaps, focus sessions and a search. Right-click an exercise there to open it, check it, show it on the Map or pick it for a focus session. It works offline.
- **See what to learn next.** Your learning roadmaps show in the left panel too, read-only.

![An exercise with its task in the comment at the top of the file, the exercise list with a row that leads back to the project, and the Files view](https://raw.githubusercontent.com/luutuankiet/teach-ide/v0.7.0/docs/images/files.png)

![The right-click menu of an exercise in the list, with Open README, while the file is scrolled down to the code](https://raw.githubusercontent.com/luutuankiet/teach-ide/v0.7.0/docs/images/open-readme.png)

![The Exercises page: progress, the last 26 weeks, and short rows with one topic open and the others closed](https://raw.githubusercontent.com/luutuankiet/teach-ide/v0.7.0/docs/images/home-exercises.png)

![A search for "07-outer-join": a line says that no exercise has that name, and the closest results show their folder names](https://raw.githubusercontent.com/luutuankiet/teach-ide/v0.7.0/docs/images/home-search.png)

![A chat that lists two exercises by title, and the exercise "Left join" open beside it after a click on its title](https://raw.githubusercontent.com/luutuankiet/teach-ide/v0.7.0/docs/images/exercise-link.png)

![The Map page: skills as branches, with flags for the focus session and a ring around the latest exercise](https://raw.githubusercontent.com/luutuankiet/teach-ide/v0.7.0/docs/images/home-map.png)

![The result page after a check: Passed, a short message from Claude, and confetti](https://raw.githubusercontent.com/luutuankiet/teach-ide/v0.7.0/docs/images/verdict.png)

## Set up

1. [Install Claude Code](https://code.claude.com/docs/en/setup), run `claude` once in a terminal and sign in.
2. Install this extension and open a folder you trust.
3. Press `Ctrl+Shift+P` and run **Set up teach-ide**. It guides you through the rest, up to your first exercise.

Run **Check my setup** at any time to see what is missing.

Stuck, or not sure what to do? Run **How exercises work**, or press the question mark above the list.

![The setup guide](https://raw.githubusercontent.com/luutuankiet/teach-ide/v0.7.0/docs/images/walkthrough.png)

The extension asks once before it installs its Claude Code plugin. It never edits your `~/.claude/settings.json`.

## Requirements

- Desktop VS Code or VSCodium, 1.106 or newer. Browser versions do not work.
- Linux, on this computer or over Remote-SSH. WSL and macOS are not tested yet.
- Claude Code, signed in. Checks and chats use your own Claude account and count toward its usage.
- tmux is optional. It keeps chats running after you close the window. File links in those chats need tmux 3.4 or newer.

## Good to know

- The exercise home saves everything in files on your computer: marks in the exercise's folder, focus sessions and map changes in `~/.config/gh-md-editor/map/`.
- Roadmaps show only when their files are on this computer. If you use the [gh-md-editor](https://github.com/luutuankiet/gh-md-editor) web IDE, you need version 0.205.0 or newer there. Open its Map once with sync on, so that it saves your roadmaps as files.
- The home has no timer, no search by meaning and no cloud sync of its own. You cannot edit roadmaps or skills in it; ask Claude in a chat to change them.
- Links work in the chat pane and, with the plugin installed, in the editor's own terminals (Ctrl+click, or Cmd+click on a Mac). They also work after you fork the chat with `/fork`. A terminal you were already using when you installed teach-ide has no links: open a new one.
- On a link in a terminal the editor asks "Allow 'teach-ide' extension to open this URI?". Tick **Do not ask me again for this extension** to be asked only once.
- Highlight to copy works only in the chat pane.
- Chats and checks start only in a folder you trust.
- A check lets Claude read files and run commands in the exercise without asking you each time. Check only exercises you trust.

teach-ide grew out of the server mode of [gh-md-editor](https://github.com/luutuankiet/gh-md-editor), a self-hosted code and markdown IDE in the browser.

[Full guide and troubleshooting](https://github.com/luutuankiet/teach-ide#readme) | [Report a problem](https://github.com/luutuankiet/teach-ide/issues)
