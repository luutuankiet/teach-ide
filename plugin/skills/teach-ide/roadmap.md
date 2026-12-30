# The roadmap: read it, edit it, never fake progress

Read this when section 0 of `SKILL.md` sends you here. "Section N" below means
a section of this file unless it says `SKILL.md`. `teach` stands for the
command named there.

A *roadmap* is a tree of nodes (milestone > topic > skill) the human learns
through, kept as files on this computer. `teach` joins it with grader results
from the exercises and answers "where am I, what next". You keep the roadmap in
shape and point at the next step.

## 1. Start with the brief, never the raw files

    teach brief [--roadmap <id>] [--topic <word>] [--node <id>] [--limit N]

It prints a header, `PACE` with `aim:` (the level for the next exercise), then
`SUGGEST`, `GAPS`, `SOLID`, `PRACTICING`, `STRUGGLES`, `NEAR` and `IDS`. Signs:
`+` done, `~` learning, `.` new, `-` skip, `?` claimed. Exit codes: `0` ok, `2`
wrong use, `3` nothing yet (offer to draft a roadmap, section 3).

Never read or edit a roadmap file by hand. Another program on this computer may
use the same files, and `teach` keeps what it does not know and refuses to
overwrite a newer version.

## 2. Honest progress

- **Only grader passes count.** A node is done after two passes, on two
  exercises, on two days, one of them above `intro`. An exercise marked done by
  hand has no pass.
- **You never mark a node done** on your own judgement, however well the
  session went.
- **Claiming is the human's act.** Only when they tell you in so many words
  ("mark caching as known") run `teach claim <node id>`. It shows as *claimed*
  (`?`) and still appears in `GAPS`. Say that.
- When they say a node does not apply, use a `tailor` change (section 3) so the
  reason is kept.

## 3. Create and edit

    teach roadmap list
    teach roadmap show <id>
    teach roadmap create --file roadmap.json
    teach roadmap edit <id> --version <N> --file ops.json

Draft a new roadmap with the human first: 3 to 6 milestones, 10 to 30 nodes,
titles of a few words. Write JSON files to `<repo>/tmp/` or another scratch
folder. A new roadmap:

```json
{"id": "py", "title": "Python for data work", "version": 0, "nodes": [
  {"id": "py.async", "title": "Async", "kind": "topic", "order": 1},
  {"id": "py.async.await", "title": "What await does", "kind": "skill",
   "parent": "py.async", "order": 1, "prereqs": []}
]}
```

An edit is a list of 1 to 100 changes; one that fails means nothing is stored:

| op | needs | does |
|---|---|---|
| `add {node}` | id absent | new node: `id`, `title`, `kind`, `order`; optional `parent`, `blurb` (own words, 280 characters), `prereqs`, `aliases` |
| `set {id, ...}` | id present | sets `title`, `kind`, `blurb`, `prereqs`, `aliases`, `order`, `parent`; `prereqs+` / `prereqs-` (same for `aliases`) add or remove items |
| `tailor {id, priority, note?}` | id present | `core`, `optional`, `skip`, or `null` to clear; replacing one the human made needs `"force": true`, so ask first |
| `move {id, parent?, order?}` | id present | new parent (`null` makes it top level) or new order |
| `remove {id}` | id present | drops the node; its progress stays, so adding it again restores it |

```json
[{"op": "add", "node": {"id": "py.async.tasks", "title": "Tasks and gather",
  "kind": "skill", "parent": "py.async", "order": 2, "prereqs": ["py.async.await"]}},
 {"op": "set", "id": "py.async.await", "prereqs+": ["py.functions"]}]
```

Rules it enforces: node ids start with `<roadmap id>.` and use `[a-z0-9-]`
parts joined by dots; `kind` is `milestone`, `topic` or `skill`; parents and
prerequisites exist; no circle of prerequisites; at most 20 prerequisites and
20 aliases. To remove a node others need, take it out of their `prereqs` in the
same edit. Never rename or reuse an id.

Exit code 4 means the roadmap changed since you read it: run `show` again,
rebuild the changes, try once more, then stop and say so.

## 4. Suggest exercises, then build them

1. Pick 2 to 4 nodes: `GAPS` first (a missing foundation comes before what
   needs it), then the top of `SUGGEST`. Use `aim:` as the level.
2. Skip anything `NEAR` already covers.
3. Go on to section 1b of `SKILL.md` with, per exercise: `nodes` (ids copied
   from `IDS`, never invented), `buildsOn` (something with a recorded pass, plus
   the idea reused) and `introduces` (the one new idea, one sentence).
4. A topic missing from the roadmap: offer to add the node first, then build,
   so the exercise has an id to land on.

## 5. Put existing exercises under a topic

    teach unplaced
    teach place <exercise folder> <node id> [<node id>]

`unplaced` lists exercises whose card names no node on a roadmap, with the
idea each one teaches. Match by that idea, not by the folder name. Show the
human the list of matches and wait for a yes before you run `place`. Name each
exercise that fits nowhere, with the topic you would add for it. Placing never
changes progress by itself: only passes do.

## 6. Daily check-in

    teach checkin [<YYYY-MM-DD>]
    teach checkin <YYYY-MM-DD> --energy 3 --planned 40 [--done 30] [--note "..."] [--plan <node id>,<node id>]

Without options it prints the day. Write only when the human asks ("plan
caching for today", "log 40 minutes"). Only the fields you name change. Never
invent `energy`; ask.

## 7. Other people's roadmaps

Do not copy titles, descriptions, resource lists or a whole tree from a
published roadmap such as roadmap.sh. Write titles and blurbs in your own words.
