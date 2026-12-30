# Changelog

## 0.3.0

- New exercises go to one shared folder, `~/dev/exercises`, the same one gh-md-editor uses. They no longer go to your project's `tmp/` folder. Exercises already in a project still show.
- The list also shows exercises in the shared folder that were made for the open project. With no folder open it shows all of them.
- A new command, "Choose Exercise Folder", changes the shared folder. It is also a button above the list.
- "Make a first exercise" works with no folder open.
- Clicking an exercise reopens the window on that exercise's folder, with only its file open. The first row of the list, "Back to" and the project's name, returns to your project. You are asked first if unsaved files, running programs or chats would be lost. Set `teachIde.reopenWindow` to `false` to stay in the current window.
- A Files view under the exercise list shows the files of the open exercise, without its solution and grading records. You can make, rename and delete files there.
- Opening an exercise shows the teach-ide side bar by itself. It never takes the keyboard from the editor, and stays away when you click through files in Explorer or Search. Set `teachIde.showPanel` to false to turn it off.
- The result of a check opens as a page at the front, with confetti on a pass. Set `teachIde.resultDisplay` to `notification` to get a small message instead.
- A help page, "How exercises work": the steps, what to do when you are stuck, and phrases to copy. Open it with the question mark above the list or the chat, or with "Stuck?" at the bottom right while an exercise is open.
- A "Check solution" button, in the title bar and at the bottom right, while an exercise file is open.
- Claude Code started in the editor's own terminal shows clickable file links and can use pair programming, when the teach-ide plugin is installed. Update the plugin too, and open a new terminal.
- The plugin's skills load a short page first and read the rest only when it is needed, so they use fewer tokens.
- Exercises are built in a subagent, so your chat stays small. Say "build it here" if you do not want that.
- Claude can look up which exercises you have done, started or not opened yet, and your roadmap, before it suggests the next one.

## 0.2.0

- Zoom buttons beside the chat. The size is kept, and you can also set it with `teachIde.chatFontSize`.
- Scroll buttons beside the chat: up, down, and jump to the newest message.

## 0.1.0

First release.

- A list of the exercises in your folder, with a check by Claude and a chat about the result.
- A chat pane on the right that runs Claude Code, with links to files and highlight to copy.
- Chats that keep running in tmux, or can be resumed without it.
- A read-only list of your learning roadmaps.
- A setup guide and a "Check my setup" command.
- A Claude Code plugin with the teach-ide and pair-programming skills.
