# Changelog

## 0.7.0

- A new exercise has no README. Its story, goal and links are in the comment at the top of the file you edit. Update the extension and the teach-ide plugin together: an older extension shows no task text for a new exercise.
- "Open README" on an exercise without a README goes to the top of its file, where the task is.
- An exercise can name the file to open in its card, `.grade/lesson.json`.
- Older exercises with a README work as before.

## 0.6.0

- Search in the exercise home finds an exercise by its name first. Type its title, its folder name, its number and title, or paste an id such as `ex:joins/02-left-join`.
- Each exercise in the search results shows its folder name.
- When you search for a folder name or an id that no exercise has, the search says so and shows the closest results.
- In a chat or terminal of the editor, Claude gives the title of an exercise as a link. Click it to open the exercise. Update the teach-ide plugin too.
- When you ask what to do next, Claude sees the unfinished exercises of your active focus session first.
- Claude no longer offers an exercise you marked as done by hand as the next one. Update the teach-ide plugin too.

## 0.5.0

- Right-click an exercise in the exercise home to open it, check it, chat about it, show it on the Map or in the side bar, pick it for a focus session, or mark it as done. This works in the list, in a focus session and in the search results. `Shift+F10` and the menu key open the menu too.
- Skills and roadmaps in the search results have a menu with Open and Show on Map.
- The exercise list in the side bar has Show on Map, Pick for a Focus Session and Mark Done in its menu.
- Show on Map selects the exercise on the Map and opens the branches around it. A button takes you back to where you were.
- You can pick exercises on the Map and save them as a focus session there. The list, the Map and the side bar share the same picks.
- Rows in the exercise list are shorter, and the name of a topic stays in view while you scroll.
- With more than 30 exercises in two or more topics, the topics start closed. "Expand all" and "Collapse all" change every topic.
- The chat pane no longer takes the keyboard when teach-ide starts for the first time.

## 0.4.1

- File links keep working after you fork a chat in Claude Code with `/fork`, or move it to the agent view with the left arrow. Before, they could disappear, or open another editor or another exercise's file. They also stay right when you then use `/clear`.
- Pair programming goes on in the forked chat, with the right exercise. Before, it could stop or follow the exercise of another chat.
- In the chat pane, a file link made by another editor, such as VSCodium, now opens in the editor you are using.

## 0.4.0

- The exercise home: one tab with all your exercises and what you have learned. Run "Open Exercise Home", or point at the exercise list and press the home button above it.
- Exercises: your progress, the last 26 weeks, and every exercise by topic. Filter the list, open, check or chat about an exercise, or mark one as done.
- Map: your skills and exercises as a map with branches. Drag items where you want them. Optional colours show what you practiced in the last 12 weeks.
- Roadmaps and Skills: each step, how far you are, and a prompt to copy for Claude. These pages are read-only.
- Focus: pick a few exercises to work on now, give the session a name and notes, and end it when you are done.
- Search by keyword through exercises, skills and roadmaps. Press `/` to go to the search field.
- The home works offline. Checks and chats still need Claude.
- A focus file with one damaged session is left as it is. Only that session is hidden.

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
