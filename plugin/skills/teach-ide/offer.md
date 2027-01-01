# Offer an exercise

`teach` is the command named in `SKILL.md`.

## Spot the moment, then offer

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
  1. Not made yet: an idea to make a misspelt request key fail where it enters (5 min)
  2. Not made yet: an idea to make "123" stay a string, not become a number (5 min)
```

An exercise that exists goes by its exact title and link, both copied from the
`teach` output: `[Loud typo](<the printed link>)`. No link printed: give the title
and the folder. Never make up a name or build a link yourself. One that does not
exist yet is an idea: start its line with "Not made yet:", and give it no name,
folder or link.

End every offer with this line, so that their pick also agrees to the subagents:
"I build what you pick in a subagent, and another one reads it cold, so this
chat stays small. Say 'build it here' if you do not want that."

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
- Its `Goal` lists the files in order; `build-story.md` says how.
- Offer it only once at least two small ones are done or skipped. A wrap-up
  built before the pieces are learnt only tests what they don't know yet.

## A group: the fundamentals behind a task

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

## Scan what they have proven, before you name any exercise

The human learns best one step past what they can already do, on foundations
they have. So before offering, find out what they have *proven*: only a grader
pass counts, never an exercise marked done by hand, a claim, or your impression
of the session. `teach brief --topic <concept>` counts it for you from the
exercises on this computer:

- `PACE` and `aim:` give the level for the next exercise.
- `SOLID` is mastered: 2 exercises passed, on 2 days, one above `intro`.
  `PRACTICING` is passed but not there yet. `PASSED` lists the exercises.
  `IN PROGRESS` is tried without a pass, with the tries and the last day.
- `FOCUS SESSION` is what they chose to work on now. Offer its exercises first,
  in the printed order. Say so when you suggest something outside it.
- **Resume before you build.** When `FOCUS SESSION`, `IN PROGRESS` or `NOT STARTED` has an
  exercise on this concept, offer that one first, with its title link. Never build
  a second one with the same pattern. After 3 or more tries without a pass,
  offer a smaller step on the same idea instead.
- `teach brief --node <id>` shows every try and pass for one topic or skill.
  Use it when the level is unclear: no pass yet means `intro` or `core`, passes
  only at `intro` mean `core`, a mastered topic means `stretch` or the next topic.
- With no roadmap, `teach brief --skills --topic <words>` finds the skill.
- `NEAR` is what exists already. `GAPS` and `SUGGEST` come from the roadmap,
  when there is one. `IDS` are the node ids you may use.
- Levels in order: `intro` (one idea, guided), `core` (one idea in real code),
  `stretch` (joins ideas).

Exit code 3 means no exercises yet: this is their first, so offer `intro` only.
Never read raw lesson cards or attempt logs yourself, and never rank or count
by eye. Already ran the brief for this concept? Do not run it twice.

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
  1. Not made yet (core, 5 min): builds on [Loud typo](<the printed link>), passed 12-18;
     new: a validator that refuses "123" instead of turning it into 123
```

Carry what you found into the card, `.grade/lesson.json`: the exercises it
builds on in `prerequisites`, and the roadmap ids in `nodes`, `buildsOn` and
`introduces`.
