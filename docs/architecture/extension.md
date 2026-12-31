---
title: The extension
covers: which file starts chats, draws the pane, lists exercises, runs a check or shows its result
verified: 2026-12-31
---

# The extension

`extension/src/extension.ts` starts two halves. They meet only in `chat-api.ts`, whose `ChatService` is all the exercise half may use of the chat half.

| looking for | file in `extension/src/` |
|---|---|
| start, resume or end a chat | `chats.ts` |
| chats that outlive the window | `tmux.ts`: a tmux server of our own; what a chat is lives in tmux options named `@ti_*` |
| arguments and environment of `claude` | `claude-args.ts`; finding the program is `claude.ts` |
| the pane | `pane.ts` on the editor side, `webview/pane.ts` in the page, `pty.ts` for the terminal |
| opening a clicked file link | `links.ts` reads the address, which is untrusted input; `openFile` in `pane.ts` opens it |
| exercise commands | `register-exercises.ts` |
| reading exercises and roadmaps | `exercises.ts`; which ones are listed is `shared-exercises.ts` |
| the shared exercise folder | `exercise-home.ts` |
| the lists on the left | `tree.ts` |
| the Files view | `files-view.ts`; what it hides, its order and which exercise it follows are in `files.ts` |
| the side bar opening by itself | `show-panel.ts`, with its rule in `files.ts` |
| reopening the window on an exercise, and Back | `exercise-window.ts`; the note one window leaves for the next is `arrival.ts`; `processes.ts` finds terminals that still run a program |
| Check solution button | `check-button.ts`, with its states in `exercise-file.ts` |
| running a check | `grade.ts`: one `claude -p` run in the exercise folder; `parseVerdict` in `claude-args.ts` reads the last JSON line with a verdict |
| showing the result | `result.ts` opens it, `result-page.ts` and `webview/result.ts` draw it |
| the help page | `help.ts` opens it; its words and the commands it may run are in `help-page.ts`; `webview/help.ts` runs in it |
| the data of the exercise home | `home/home.ts` is the only file to import: `openHome`, `current`, `refresh`, `onChange`, `close`. |
| the tab and pages of the exercise home | `home/panel.ts` and `webview/home/`, see below |
| first run and walkthrough | `setup.ts`, `marks.ts` |

## When the side bar opens by itself

- Opened from the list or the command palette, or the window just reopened on the exercise: always.
- Opened any other way: only for a kept tab in front, and once per exercise per window. An extension cannot ask which view the side bar shows. A single click in Explorer or Search opens a preview tab, so a preview never counts, and neither does any tab when `workbench.editor.enablePreview` is off. A file link in a chat also opens a preview. Making a file in an exercise with Explorer uses up its one time.
- The editor first reports a new tab as opened but not in front, and a moment later as changed and in front. The rule is applied at that second moment, once per opened tab, so keeping a preview tab later (a double click in Explorer) does not count.
- `reveal` with `focus: false` shows it, so the keyboard stays in the editor. `teachIde.showPanel` turns all of this off.

## The data of the exercise home

`homeData()` in the plugin reads the learner's small files. `home/` keeps its last answer in a database, so that a new window shows it at once. The small files are the record: the database can be deleted at any time.

| looking for | file in `extension/src/home/` |
|---|---|
| the thread that reads and owns the database | `worker.ts`, bundled as `dist/home-worker.js`; a full read would freeze the editor |
| did anything change | `sources.ts` notes each path `homeData()` looks at, with its time and size |
| tables, damage, several windows | `database.ts` |
| keyword search | `search.ts`, run by the worker; the order comes from the web's `learner-search-rank.mjs`, copied unchanged |

- When new data arrives, the search field asks the same words once more and keeps the chosen result if it is still there.
- Search ranks every item of the last answer, with or without a database file. A full-text table could not narrow them first: a score depends on how many items hold a word, and typing slips and other names are not found there. README text and code are not searched.
- Any change means one full read. A search asked meanwhile waits for it: about 0.4 s with 1000 exercises.
- Each set of open folders has its own answer, kept by `scope`.
- Raise `SCHEMA` when a table or the shape of the answer changes. A damaged file is never repaired or replaced: the next number in `home-<schema>-<number>.db` takes over. Files with another number are not read, and are removed when nobody wrote to them for a month.
- `plugin/` must not import `node:sqlite`: it also runs on older Node.

## The pages of the exercise home

One editor tab holds one Svelte app. The editor side sends the whole answer of `homeData()`; a page only draws it.

| looking for | file in `extension/` |
|---|---|
| the tab, its restore after a reload, refreshes, commands | `src/home/panel.ts`; `watch.ts` says which files cause a refresh |
| messages both ways, and the check that refuses others | `src/home/messages.ts` |
| types of the data | `src/home/data.ts`, written by hand: change it together with `home-data.mjs` |
| writing the learner's files | `src/home/saves.ts`: marks by hand, focus sessions through `focus-writer.ts`, and map pins through `map-writer.ts`, into `map/state.json` |
| navigation, loading, problems | `webview/home/Home.svelte` |
| a page | `webview/home/<id>/Page.svelte`, one folder each; the map draws with the copied `MapCanvas` |
| the map's item card, and what lies on top of the graph | `webview/home/map/Card.svelte`; `marks.ts` has the rules for moves, the focus session and "You are here", without page code |
| practice colours of the map | the copied `map-practice.ts`, fed from each exercise's `byDay` |
| search field in the header | `webview/home/search/`; `/` goes to it |
| the exercise list: filters, topics, activity | `webview/home/exercises/`; `list.ts` has the rules, without page code |
| the right-click menu of an exercise or a search result | `webview/home/shared/`: `item-menu.svelte.ts` opens it, `ItemMenu.svelte` has its entries |
| the right-click menu of the exercise list in the side bar | `view/item/context` in `package.json`; `show` in `src/home/panel.ts` passes the choice to the page |
| focus sessions, and the bar for picked exercises | `webview/home/focus/`; `changes.svelte.ts` sends the changes, `sessions.ts` has the rules, without page code |
| steps, states and prompts of Roadmaps and Skills | `webview/home/roadmaps/`; the Skills page uses its outline and detail. The graph's places come from the copied `roadmap-graph.ts`, with one column in place of `dagre`; it scrolls and has no zoom |
| parts that several pages use | `webview/home/shared/`; colours and buttons are in `webview/svelte-page.css` |

**To fill a page**, work in its folder. It gets `data`, `view`, `setView` and `send` (`page-props.ts`). `view` is any small JSON object the page wants back after a reload or in a new tab. It may come from an older version, so check each field. Read it once at the start: the page is built again when the reader comes back to it.

**A search result opens a page** with `target: { kind, id }` in that page's `view` (type `Target` in `messages.ts`):

| `kind` | page | `id` |
|---|---|---|
| `roadmap` | `roadmaps` | the roadmap's id |
| `milestone`, `topic` | `roadmaps` | the id of the item in the roadmap |
| `skill` | `skills` | the id in the skill map, or the id of the whole map |

The page is built again each time, also when it is already open. It reads `view.target` once at the start, saves its view without `target` at once (else a reload jumps there again), and calls `showItem()` from `shared/target.ts`, which scrolls to the item's `data-id` and focuses it. Steps must be inside `.steps`: a roadmap's button may have the same id as a step. An id that is not there changes nothing. An exercise has no target: it opens in the editor.

**The Focus page saves through one queue** (`changes.svelte.ts`), which lives as long as the tab, not the page:

- One change is under way at a time. It carries the id and times of the session as last read (`expect`), and the editor side answers it with `saved`.
- `focus-writer.ts` compares them with the file. If the session was changed somewhere else, it saves nothing and says so. The page then shows the session as it is now and keeps what was typed until the reader picks one of the two texts.
- After 20 seconds without an answer the reader can stop waiting. The change may be saved or not, so the file is read again.
- Never write the list of `homeData()` back: it leaves out sessions that cannot be read. This page says how many are left out and leaves them in the file as they are. The web IDE refuses the whole file when one session in it is bad, and shows none.

**To add a page**, make its folder, add its id to `PAGE_IDS` in `messages.ts` and one line to `webview/home/pages.ts`.

- Pages may not use inline styles in HTML text, outside files or `eval`: the content rule blocks them. Styles in a `.svelte` file and Svelte's `style:` directive work.
- A page asks for an exercise by its `dir`. The editor side runs nothing for a folder that is not in the data.
- Count passes with `coreState`. The learning graph's `state` says `done` for a mark by hand too.
- A mark by hand is a `manual-complete` row in the exercise's attempts log, and undoing it a `reopened` row. `saves.ts` reads the log again first, as the page may be old.
- The data does not say which exercises belong to the open project, so the list has no filter for it.
- In a test, set `HOME` as well as `GH_MD_EDITOR_HOME` (`test/learner-folder.ts` does). Otherwise the shared exercise folder of the computer is read too.
- A step's state comes from the plugin, and `test/home-roadmaps.e2e.ts` compares every one with `teach brief --node`. One difference is meant: a skill marked by hand counts on the page, not in `teach brief`.
- The tab keeps running while hidden, but messages to it are lost then. `panel.ts` sends the data again when it is shown.

### From a found exercise to a focus session

- **One menu.** Rows of the list, items of a focus session and all search results open the same menu, by right-click, Shift+F10 or the menu key. Shift + right-click leaves the editor's own menu. Without our menu on a search result, the editor's menu takes the keyboard and the results close.
- An entry that cannot work stays in the menu, greyed, with the reason: "Not on this computer" or "Not linked to the Map". Roadmaps, their parts and skills have only Open and Show on Map.
- **Show on Map** puts the item in `show` of the Map's `view`, for one use. The Map opens the branches around it, selects it, and turns "Hide done" off if that hid it, and says so. `origin` in `Home.svelte` is the way back; choosing a page in the navigation drops it.
- **Picks** are one list, `changes.picks`, for the exercise list, the Map and the side bar. They are saved with the Map's `view`, so they outlast the tab. They hold the ids of the list. The graph may know a renamed exercise by another id, so the Map translates both ways.
- **A choice in the side bar** may come before the home has its data. The page keeps it until the exercise is there, or until loading ends without it.
- **Topics** fold. With more than 30 exercises shown in two or more topics they start closed; what the reader chose is saved in `groups` and wins. `folded` is how 0.4.1 and older saved it, and is still read.

### The map

- **Marks.** Flags show the exercises of the active focus session, and on a branch how many of them are cleared. The orange ring is "You are here": the exercise with the latest `last`, or the closed branch around it.
- **Practice colours** are off until the reader turns them on; the switch is kept in the page's `view`. Only the last 12 weeks count, newer work more. The four strengths compare an item with the busiest one of its kind.
- **Pins.** A drag sends only the items that changed, `null` for one put back, and saves run one after another. The page keeps a move on top of the saved pins until the file has it, so new data never undoes a drag.
- **`pinsRefused`** answers a save that failed, with its pins and the reason. The page takes back those moves, but not a later move of the same item, and shows the reason.
- **The legend** lists only what this page draws. When the page starts to pass `light` to the canvas (a lit path or route), add its colours back.

## Easy to miss

- **The first start must not take the keyboard for the chat pane.** `setup.ts` calls `showQuietly()`, not `focus()`. The editor closes an open command list that loses the keyboard, and the command chosen in it never runs, without a message.

- **The extension runs plugin code.** It imports `exercise-place.mjs`, `learner-core.mjs` and `home-data.mjs` from `plugin/skills/teach-ide/scripts/`. A change there changes both products.
- **The plugin is inside the package.** `build.mjs` copies `plugin/` to `dist/plugin` without its tests. Chats load that copy with `--plugin-dir`.
- **`.vscodeignore` is an allow list.** It excludes everything, then names what ships. A new shipped file outside `dist/` and `media/` needs a line there.
- **Files without editor code** say so in their first comment. Keep them free of `vscode` imports: that is what lets `npm test` run them in plain Node.
