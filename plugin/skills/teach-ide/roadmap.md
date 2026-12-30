# The roadmap: read it, edit it, never fake progress

Read this when `SKILL.md` sends you here. "Section N" means a section of this
file. `teach` stands for the command named in `SKILL.md`.

A *roadmap* is a tree of nodes (milestone > topic > skill) the human learns
through, kept as files on this computer. `teach` joins it with grader results
from the exercises and answers "where am I, what next". You keep the roadmap in
shape and point at the next step.

## 1. Start with the brief, never the raw files

    teach brief [--roadmap <id>] [--topic <words>] [--limit N]

It prints a header, `PACE` with `aim:` (the level for the next exercise), then
`IN PROGRESS`, `NOT STARTED`, `SUGGEST`, `GAPS`, `SOLID`, `PRACTICING`,
`PASSED`, `NEAR` (with `--topic`) and `IDS`. Each node shows its state: `solid`, `passed`, `learning`, `new`,
`claimed` or `skip`. Exit codes: `0` ok, `2`
wrong use, `3` nothing yet (offer to draft a roadmap, section 3).

    teach brief --node <id>                 the tries and passes for one topic or skill
    teach brief --skills [--topic <words>]  a starter list of skills, with their passes

It counts exercises from every project on this computer. Unfinished work comes
before a new topic. With no roadmap, suggest from the skills list: what is in
progress first, then a skill close to one that is passed.

Never read or edit a roadmap file by hand. Another program on this computer may
use the same files, and `teach` keeps what it does not know and refuses to
overwrite a newer version.

## 2. Honest progress

- **Only grader passes count.** A node is done after two passes, on two
  exercises, on two days, one of them above `intro`. An exercise marked done by
  hand has no pass.
- **You never mark a node done** on your own judgement, however well the
  session went.
- `claimed` means the human marked it known in another program. It is no proof:
  it still appears in `GAPS`. Say that.
- When they say a node does not apply, offer to remove it (section 3).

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
3. Go on to `offer.md`. The card takes node ids copied from
   `IDS`, never invented: `nodes`, `buildsOn` (ids with a recorded pass) and
   `introduces` (the new one).
4. A topic missing from the roadmap: offer to add the node first, then build,
   so the exercise has an id to land on.

## 5. Other people's roadmaps

Do not copy titles, descriptions, resource lists or a whole tree from a
published roadmap such as roadmap.sh. Write titles and blurbs in your own words.
