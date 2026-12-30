---
name: teach-ide
description: Turns a design fork or a shaky fundamental into 2 to 4 tiny code exercises the human solves in their own editor and an AI grades, and keeps a simple roadmap of what they have proven and what to learn next. Use when the human asks "why this way", hesitates on a concept, picks between designs they cannot yet judge, asks for an exercise, a drill or practice, wants "the fundamentals behind this task" or "a group of exercises for this", or says "my roadmap", "what should I learn next" or "add a topic to my roadmap".
---

# teach-ide: learning, from roadmap to exercise

The human learns by writing real code, running it and seeing the output prove
the idea. Watching you work does not stick, and neither does answering a
question in words. So when a *fundamental* blocks them, you pause the main
work, build a small *exercise* from the session's own code, and let them
solve it. It works in any terminal. With the teach-ide extension for VS Code
or VSCodium, the exercise also shows in the exercise tree on the left, with
buttons to open it, check the solution
and chat about it.

## 0. Pick the path

One small command comes with this skill. Everywhere below, `teach` stands for
this, so write it out in full when you run it:

    "${CLAUDE_SKILL_DIR}/scripts/teach"

It needs Node.js and nothing else. If it says there is no Node.js, tell the
human once, then carry on without it: use
`<repo>/tmp/<YYYYMMDD>/teaching-exercises` as the folder in section 2, skip the
roadmap, and check the exercise by hand. Add `--project <project>` when the
current folder is not the project.

Every path starts with the same cheap look at what they have, so you never
advise or teach blind:

    teach brief --topic <concept>
    teach search <subject words>

`brief` says what they have proven, at what pace, and what comes next.
`search` lists their exercises and roadmap topics on a subject. Grep last:
inside the paths `search` gave, or when it found nothing.

| the human wants | do |
|---|---|
| where they stand, what to learn next | read `roadmap.md` sections 1, 2 and 4 |
| a roadmap, or a topic added, reworded, moved or removed | read `roadmap.md` section 3 |
| an exercise, a drill, or help with a design fork | go on with section 1 below |
| the fundamentals behind a task, as a group to work through | section 1a below |
| what this session taught, looked back on | the steps below |

**Looking back on a session.** When the human asks what they learned or where
it fits:

1. List the 1 to 4 fundamentals the session really turned on, from the
   conversation. Not every tool or command it touched.
2. Run the brief once per fundamental and match each to a node id from `IDS`.
3. Report one line each: the node, its state there (done, learning, new,
   claimed), or "not on the roadmap".
4. Offer, then wait: add a missing node (`roadmap.md` section 3), or build an
   exercise on a new or shaky one (section 1b).

A session is never proof. Do not mark anything done from it.

## 1. Spot the moment, then offer

Wear the teaching hat at one of these moments:

- a **design fork** the human must pick but cannot yet judge (TypedDict or a
  pydantic model, a CTE or a temp table, sync or async);
- a **fundamental** they are unsure of: they ask "why", ask the same thing
  twice, approve something they clearly did not follow, or say so;
- they ask for an exercise, a drill or practice.

Offer, never impose. Name 2 to 4 exercises, **one fundamental each**, one line
per exercise saying what they will make happen, then let them pick (or skip
all). Example:

```
Two things decide this fork. Want an exercise for either?
  1. loud-typo: make a misspelt request key fail where it enters (5 min)
  2. coerce-vs-reject: make "123" stay a string, not become a number (5 min)
```

Build only what they pick. The main work stays paused until they finish or
skip; skipping costs nothing.

**Also offer one wrap-up exercise** after the small ones, numbered last
(`05-wrap-up-<slug>`). The small ones each teach one fundamental alone; the
wrap-up makes the human join them in one small codebase, so they see how the
pieces fit together in a real solution. Example: a tiny package with a `models.py`,
a `loader.py` and a `main.py`, where the request is validated where it enters
(01), coerced or rejected on purpose (02), and the whole run prints one report.
- It is still throwaway and runs in under a minute, but it may have several
  modules, packages and TODOs across files.
- Every TODO sits in a file the human opens; nothing to solve hides in
  `snapshot/`.
- It needs a `README.md` at the exercise root (below).
- Offer it only once at least two small ones are done or skipped. A wrap-up
  built before the pieces are learnt only tests what they don't know yet.

## 1a. A group: the fundamentals behind a task

When the human wants everything a task needs, to work through in their own time:

1. Say the task in one line. Ask only when it is unclear.
2. Name the 3 to 6 fundamentals it turns on, each with the place in the task
   where it shows up.
3. Run `teach search "<fundamental>"` for each. Use an exercise they already
   have before you build a new one.
4. Show the group in 3 to 8 lines: what exists, what is missing, and what is
   too far for now because a prerequisite has no pass.
5. Build the ones they pick, at most 4 in one go, all in **one `<topic>`
   folder** named after the task, numbered in learning order. That folder is
   the group: the exercise tree shows it as one, with its progress.
6. Offer to add the missing fundamentals to the roadmap (`roadmap.md` section
   3), and wait for a yes.

When they come back to the task, look at the group's progress, say what they
can now take over, and hand over one real piece first. A finished group is
evidence that they can do the task, not proof.

## 1b. Scan what they have proven, before you name any exercise

The human learns best one step past what they can already do, on foundations
they have. So before offering, find out what they have *proven*: only a grader
pass counts, never an exercise marked done by hand, a claim, or your impression
of the session. `teach brief --topic <concept>` counts it for you from the
exercises on this computer:

- `PACE` and `aim:` give the level for the next exercise.
- `SOLID` is mastered: 2 exercises passed, on 2 days, one above `intro`.
  `PRACTICING` is passed but not there yet. `PASSED` lists the exercises. `STRUGGLES` is 3 or more tries
  without a pass.
- `NEAR` is what exists already. `GAPS` and `SUGGEST` come from the roadmap,
  when there is one. `IDS` are the node ids you may use.
- Levels in order: `intro` (one idea, guided), `core` (one idea in real code),
  `stretch` (joins ideas).

Exit code 3 means no exercises yet: this is their first, so offer `intro` only.
Never read raw lesson cards or attempt logs yourself, and never rank or count
by eye. Already ran the brief in section 0 for this concept? Do not run it twice.

Then pick 2 to 4 exercises from what the scan shows:

- **Gaps first.** A fundamental missing under the topic (a `GAPS` line, or a
  prerequisite with no pass) comes before the exercise that needs it.
- **Builds on a pass.** Each one names an exercise or node the human already
  passed, and the ONE new idea it adds. Related concepts are welcome; they do
  not have to be the same topic.
- **One level above recent first-try success.** Read `PACE` (or `aim:`):
  first-try success above 85% moves up a level, below 70% moves down and
  builds on an easier pass, otherwise keep the level. A `STRUGGLES` item gets
  a different angle one level easier, never a repeat.
- **Never duplicate** anything in `NEAR`. Build on it instead.

The offer then reads, per line, what it builds on and what is new:

```
  1. coerce-vs-reject (core, 5 min): builds on 01-loud-typo (passed 12-18);
     new: a validator that refuses "123" instead of turning it into 123
```

Carry what you found into the card, `.grade/lesson.json`: the exercises it
builds on in `prerequisites`, and the roadmap ids in `nodes`, `buildsOn` and
`introduces`.

## 2. Build the exercise folder

Once they have picked, read `build.md` beside this file and follow it for each
exercise. It covers the folder, the story, the code, the lesson card and the
checks before handover. Do not build from memory: the extension and the grader
read exact file names.

## 3. Hand it over

Tell the human, in this order:

1. The path to the file they edit, as a plain path.
2. How to run it: the one command from `Run it yourself`.
3. How to check it. In VS Code or VSCodium with the teach-ide extension: find
   it in the exercise tree on the left, press **Open exercise**, write the
   code, then press **Check solution**. **Chat about this exercise** opens a
   chat in the pane on the right. Without the extension: "tell me when you
   want it graded" is enough.

Mention the extension once per session at most, and never as a requirement.
Then wait. Resume the main work when they report a pass, mark it done or skip
it.

## 4. When you grade in chat

If the human asks you to grade, follow `grader-prompt.md` yourself, but talk to
them instead of ending on the JSON line. Then record the result:

    teach verdict pass --exercise <exercise folder> --message "<your message>"

- Use `retry` instead of `pass` when it is not there yet. A pass marks the
  exercise done, so the human needs no second check.
- Run it once per grading, and as the whole command: nothing before or after
  it, or the human gets an extra permission question.
- When the chat was started to grade and its instructions ask for a final JSON
  line, give that line and do not run this command: the attempt would count
  twice. Once the human talks to you about that check, it is over: save a new
  verdict with this command.

## 5. After a pass

Show the reference solution as a short worked example only if they ask, or
if their solution took a very different road; name the concept at the end in
one line. Then tie it back: "this is the reason we pick X in the fork above",
and carry on with the main work.
