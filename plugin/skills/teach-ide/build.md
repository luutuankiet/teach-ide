# Build an exercise

Read this once the human has picked an exercise. `teach` stands for the command
named in section 0 of `SKILL.md`; "section 1b" and "section 3" are there too.

## 2. The folder

Every exercise follows one folder contract, shared with the teach-ide extension.
It scans for any folder named `teaching-exercises/` and reads it this way, so
keep the names exact:

```
<folder>/<topic>/<NN-slug>/      <folder> ends in teaching-exercises, see below
  README.md        the story, the concept, links to read, where it lives in their code
  ex.py            the file the human edits (ex.<ext> for other languages)
  snapshot/<module>.py   optional: the session code `ex` imports, cut down,
                   with its fakes and sample data written in
  .grade/task.md   the challenge and the run command, for the grader
  .grade/lesson.json   the lesson card: principle, pattern, origin, level, time, tags
  .grade/check.py  optional facts script; exit 0 = facts pass
  .grade/solution.py   your reference solution, grader-only
  .grade/prompt.md     copy of grader-prompt.md beside this file
  .grade/starter/  the untouched starting files, copied last (section 2c)
```

- **Ask where `<folder>` is; never pick it yourself.** `<project>` is the
  folder in the repo that the session works in:

      teach where --project <project>

  It prints the folder, and says so when git would pick up the exercises. In
  that case ask the human before you touch their `.gitignore`.
- **In a session inside an exercise**, the project is not the current folder.
  `teach where` run there prints the project the exercise came from; read the
  real code there.
- `<topic>` groups exercises for the progress count (`pydantic`, `sql-windows`);
  `<NN-slug>` is a two-digit order plus a short name (`01-loud-typo`).
- **`<topic>/<NN-slug>` must be new.** Two exercises with the same pair get
  mixed up. `teach where --project <project> --new <topic>/<NN-slug>` says
  `free` or `taken`.
- **Use a language and tools this computer has.** The session's own language
  comes first. Check that the run command works before you build on it: `uv`
  or `python3` for Python, `node` for JavaScript. The files here use Python
  and `uv`; the same five regions work in every language.
- Never create `.grade/attempts.jsonl` yourself. The extension or
  `teach verdict` appends one line per graded or manually completed attempt; no file means "not started".
- Always write `.grade/lesson.json` (see below).
- **Every exercise has a `README.md` at its root**: the page that grounds the
  human before they touch code. It sits at the top of the exercise's file
  tree. It answers four things: what is going on in the program
  this was cut from, what fundamental this teaches and why it matters, what
  to read to be able to do it, and where the same idea lives in the code they
  work in. `templates/README.md` is the shape. **Open exercise** shows the
  file named on the `Entrypoint:` line, so keep that line exact.
  - **`The story`**: the full story, as described below, before anything else.
  - **`What you'll learn`**: the fundamental by name, in 2 to 4 plain
    sentences, with a tiny before/after example. Then one sentence on why it
    matters in this session's code.
  - **`Follow the data`**: first which file to edit and, if there is a
    snapshot, which file to read, what is fake in it, and that they may write
    their solution there too. Then one line per
    step with the function, the type in and the type out.
  - **`Read first`**: 2 to 4 links, best source first. The first source comes first: official usage docs or the spec. Then
    one blog or walkthrough that shows the idea used for real, ideally by its
    author or a known practitioner. Each link gets one line on what to read
    there (a section name, a question to keep in mind). Check every URL as
    in section 2a; only `ok` or `replaced` links go in.
  - **`In your codebase`**: 1 or 2 repo-relative `path:line` places, each with
    one line on what to look at.
  - **`Goal`**, **`Run it yourself`**, **`Pass when`**: the same as the
    `ex.py` comment, so the README works on its own.
- A wrap-up, or any exercise with more than one file to edit, adds a
  **`Trail`** to its README: the files in the order to open them, each with
  its TODO in one line. `.grade/task.md` lists every file the grader must
  read. `.grade/solution/` holds the finished files with the same paths,
  instead of one `solution.py`. Its `Read first` links back to the small
  exercises it builds on, as well as to the docs.
- `templates/README.md`, `ex.py`, `check.py` and `solution.py` beside this file are the shape to
  copy. Copy `grader-prompt.md` to `.grade/prompt.md` unchanged: the extension
  sends that file to the grader, and falls back to its own shorter prompt
  when it is missing.

### The story: the learner arrives cold

Treat the learner as someone who has never seen this project, even when they
sat in the session. Types say what a value looks like; the story says why it
exists. Without it they meet `delimiter="/"` or `generation=11` and have to
stop and ask you. So the full story stands at the top of `ex.py` and again in
the README, before any step or code, under the heading `The story`. Each
exercise carries its own: never "as in 01".

Tell it in this order, in about 15 to 30 lines:

1. **The job**: what the program does, for whom, and what starts it.
2. **One item's life**: follow one real item, with its real name and values,
   through numbered steps from where it is born to where it ends. Name who
   does each step.
3. **The bad day**: the same item when it goes wrong, and what that costs
   someone. When time or versions matter, put the normal day and the bad day
   side by side.
4. **You are here**: which step the learner writes, who calls it, what
   question the caller is asking, and what it does with the answer.

```
The story
  Every night each store uploads sales.csv to one shared bucket. At 06:00 a
  job loads the new files, then moves each one to done/.
    1. store S1 uploads "sales.csv"          the bucket calls it version 11
    2. the job reads it and remembers "11"
    3. the job loads the rows
    4. the job moves the file to "done/sales_0600.csv"
  On a bad day S1 uploads a corrected "sales.csv" during step 3. Same name,
  but now version 12. Step 4 must not remove it: nobody has loaded 12 yet.
  You are here: step 4. The job calls move("sales.csv", version=11), where 11
  is the version it read in step 2.
```

- **Explain each name before its first use**: services, parameters, domain
  words, error types, case labels. For a parameter, say what value it has in
  this run, who supplies it and what breaks without it. "`delimiter`: skips
  names that contain it" is a rule; "everything sits in one flat list, and
  `done/` is only part of a name, so without `delimiter` yesterday's files
  look new" is a reason.
- **Show what goes in and what comes back.** For each function the learner
  writes, say what it is for, then list the sample values and what the caller
  needs back for each, above all the case that returns nothing. When an item
  is copied or moved, say what exists in both places after each step.
- **Put a "why" comment where the code needs it**, snapshot included: above a
  function, who calls it and to find out what; beside an argument or sample
  value that carries the story, what it means there. Skip code that explains
  itself.
- **Tell everything about the situation, nothing about the fix.** The only
  hard part left is the fundamental. If a parameter *is* the fundamental, show
  the problem it solves and leave its use to the learner.
- **Plain words**: short sentences, one idea each, active voice, one word for
  one thing throughout. Use the project's own terms, from its `GLOSSARY.md` or
  `CONTEXT.md` when it has one, and explain them.
- **True to the source.** Read the real code around the slice, including what
  runs before and after it, and tell only what it shows. Check how a faked
  service behaves (what a parameter means, which error it raises) in its
  official docs or the installed library, never from memory.

### ex.py: what the human sees

Top to bottom, exactly five regions:

1. **The task comment.** The full story first, under `The story`. Then
   `Challenge:` plus one sentence on the goal, then 1 to 5 numbered steps,
   each opening with a verb ("Replace", "Build", "Run"). Then, in this order:
   - **`Run it yourself:`** the exact commands, ready to paste, so the human
     sees the output before pressing "Check solution". Say where to run from
     (`cd` into the exercise folder), the tool it needs and how to get it
     (`uv`, `node`, `duckdb`), every argument or flag the run takes with one
     line on what it does, and the output kept:
     `uv run ex.py 2>&1 | tee out.txt`. If the harness takes arguments (a
     case name, `--verbose`), show one example run with them.
   - **`Pass when ...`**: what the output must show.
   - With a snapshot, one line saying that editing `snapshot/` is fine: their
     code counts in either place.
   - **`Learn:`** the fundamental by name, in one line, and "links in
     README.md". The links and codebase places live only in the README, so
     the story has room here.
   - a **"Don't worry about X yet"** line for every tempting side quest, and
     "Docs and search are fine."
2. **The shapes**, under a `Shapes` comment: the named type of each payload,
   with a comment on every key whose meaning is not obvious. Import the ones
   that live in `snapshot/`. They sit above the edit zone so the human meets
   the data before the code.
3. **The calls**, between `# --- the calls, for your IDE ---` and
   `# --- end of the calls ---`: the calls the harness makes, written out one by
   one as live code. See "The calls" below.
4. **The edit zone**, between `# --- your code goes below this line ---` and
   `# --- your code goes above this line ---`. It holds the current code, the
   way it is in the session today, so the human changes something real.
5. **The setup**, under `# Pre-built harness: do not edit below.` Realistic
   sample input (a good case and the bad cases that prove the point) and a loop
   that prints one labelled line per case. The printed lines are the proof.

### The calls: the learner's IDE comes first

A harness that loops over a dict of cases is good for the grader and hard on
the learner: to know what one case does they must run the loop in their head.
So write the same calls out, as real, live code. The learner opens the file and
the IDE answers in place, with a red line, a hover or go-to-definition.
Nothing to uncomment, nothing to run and no output to parse.

```python
# --- the calls, for your IDE ---
# Read what the checker says about each call. Red lines here are expected.
# Nothing calls try_calls(), so no line in it can break your run.
def try_calls() -> None:
    """The harness below makes the same calls in a loop."""
    # good
    IncomingRequest(run_time="2026-12-14T00:00:00")
    handle({"run_time": "2026-12-14T00:00:00"})

    # typo
    IncomingRequest(runtime="2026-12-14T00:00:00")
    # The checker is silent on the next line: a raw dict may hold any key.
    handle({"runtime": "2026-12-14T00:00:00"})
# --- end of the calls ---
```

- **Real code only.** Every name exists or is imported at the top of the file,
  and every value is written out. No `->` arrows, no `...`, no names that
  only appear in printed output. The one name that may be missing is a case
  about a name that does not exist.
- **Native first.** Write a case as a constructor or a function call with real
  objects whenever one exists. A dict or JSON text stands only where the
  program really receives raw data, and then its native twin goes beside it:
  a checker cannot see a mistake inside raw data. The harness follows the same
  rule: its cases are objects unless raw input is what the program gets.
- **Say where the checker is silent.** When a call is wrong but only the run
  shows it, a note above the call says so. Otherwise no red line reads as
  "correct". Do not announce the errors the checker does show.
- **Same labels as the output.** Each group opens with the label its case has
  in `out.txt`. Show the full path of one good case, then only the calls that
  differ in the others. When a result depends on a fake, say what the fake
  holds.
- **Inside a function that nothing calls**, so a bad call cannot stop the run.
- **Commented out only when a live call would break something**: a compiled
  language, where a type error stops the build, or an exercise whose own run or
  `check.py` runs a type checker over this file. Then comment out the whole
  section: calls once, notes twice (`# # typo`), so uncommenting leaves valid
  code. The line above the function says to uncomment, and why it is commented.
- **The situation, not the fix.** The calls never show the code the learner has
  to write.
- **Check what it shows.** `check_types.py` lists the errors in this section
  apart from the rest. Compare that list with the cases:
  each error is one you meant, and each wrong call without an error has its
  note. An import that does not resolve hides errors, so it is always a
  problem.

[type-checks.md](type-checks.md) has the form for other languages. Leave the
section out where no type checker exists (SQL, dbt).

### snapshot/: the real code as one readable file

A cold reader wants one story from top to bottom, not a tour of helper files.
So the snapshot is an *edited* copy: take the session's real code, cut it
down, and write every fake, stub and sample row straight into it. If the real
code is one short function, paste it into the edit zone and have no
`snapshot/` at all.

```python
# Copied from acme/pipelines, src/alerts.py at 3f2c1ab, cut down.
# You can solve this in ex.py alone; writing your code here is fine too.
# "Injected:" and "Replaced:" mark what differs from the real code.
from typing import TypedDict


# Injected: the real code passes plain dicts; this names their keys.
class AlertRow(TypedDict):
    store_id: str
    late_minutes: int  # minutes after the agreed arrival time


# Injected: stands in for bigquery.Client and always answers with these rows.
class FakeBigQuery:
    def query(self, sql: str) -> list[AlertRow]:
        return [{"store_id": "S1", "late_minutes": 5}, {"store_id": "S2", "late_minutes": 90}]


# Replaced: the real parameter is a bigquery.Client.
def late_stores(client: FakeBigQuery, limit: int) -> list[str]:
    rows = client.query("select store_id, late_minutes from alerts")
    return [row["store_id"] for row in rows if row["late_minutes"] > limit]
```

- **Put it where the reader meets it**: a fake or sample sits directly above
  the first code that uses it, with its shape above that. Cases the harness
  passes in stay in `ex`.
- **Mark every difference** with one plain comment above it, in any language:
  `Injected:` for code you added, `Replaced:` for code you changed or cut,
  saying what the real code has there. It covers the one definition or
  statement below it. The first line is always `Copied from <repo>, <path> at
  <commit>`.
- **The learner may edit it.** In practice they change a class where it is
  defined, so their solution counts in `ex.*`, in `snapshot/`, or split over
  both.
- **Leave the lesson's behaviour alone.** When you cut it down,
  change only calls to the outside, loose types, and lines the exercise does not
  need.
- **Keep it small.** Keep only code the run reaches, about 100 lines in all. A
  fake has only the methods that get called, returns fixed answers and holds
  no logic of its own. Samples are the 2 or 3 rows that make the cases differ,
  with only the fields the code reads. Over about 40 injected lines means the
  slice is wrong: pick a smaller one.
- **One file, even when the real code spans several modules.** Join the pieces
  in the order they are called, each under its own `Copied from` line. Keep
  two files only when the split between them is the lesson; then each fake
  lives in the file that calls it.
- **A separate file is right only when** the code must really read it from disk
  (a CSV, a parquet, a YAML config), the exercise is the wrap-up, whose point
  is several files, or the language or its tools demand one (`tsconfig.json`,
  `go.mod`, a dbt model's YAML). In a wrap-up, fakes still go inside the
  module that uses them. In doubt, one file.

### 2a. Check links without flooding your context

Never fetch a page into your own context to check it. Send all of an
exercise's links in one batch to one cheap subagent (the smallest model),
briefed with the path to [link-check.md](link-check.md), the concept, and the
entries. An entry is a URL or a description of the page you want ("the
pydantic docs page on strict mode"). It returns one table: status, title,
URL, one line. Put only `ok` or `replaced` links in the README. Local files in
the repo need no check; read the line you cite. Without subagents, check with
`curl` and print only the status, the title and whether the page has an element
with the id after `#`.

### 2b. Cold-read it before handover

You know the session, so you cannot see what you left out. When the files are
final, give one fresh subagent on the smallest model the path to
[cold-read.md](cold-read.md) and the paths of the learner's files only:
`README.md`, `ex.*` and `snapshot/`, never `.grade/` and no background from
you. Compare its retelling with the real workflow, fix every gap and spoiler
it lists, and correct whatever it understood wrongly. Run it a second time,
with a new subagent, only if the first found gaps. Fix what the second finds
and stop there. Then run `check.py` and `check_types.py` again.

### 2c. Keep the starting files

Last step before handover, when nothing will change any more: copy what the
learner sees, with the same paths, into `.grade/starter/`. From the exercise
folder:

    rm -rf .grade/starter && mkdir .grade/starter
    tar --exclude=./.grade --exclude=./out.txt --exclude=__pycache__ --exclude=.venv \
      --exclude=node_modules -cf - . | tar -xf - -C .grade/starter

Do this only while the files are untouched; never make a starter from files the
learner has edited. It is kept for a future restore. Nothing reads it
yet, so do not offer the human a restore.

### 2d. Check the folder

Last, after the starting files are kept:

    teach check <exercise folder>

It checks the folder contract, the lesson card and its node ids, and looks for
solution lines in the README. Fix what it lists and run it again; hand over only on `ok`.

### Shapes: the learner can see the data

Never make the learner guess what a value looks like. In every language:

- **Name every payload they can follow**: the sample input, what passes between
  functions, and what leaves for another service or worker. Small internal
  helpers can stay plain.
- **Type everything outside the edit zone**, snapshot included, with no
  catch-all types (`dict`, `any`, `Object`). Where the real code has one, put
  the named shape in its place and mark it `Replaced:`. The edit zone stays as
  it is in the session; if that is loosely typed, name the shape beside it.
- **Pick the first kind that fits**: a type the codebase already has, then the
  language's plain record for that value. Use a validating type only where the
  code really validates: a type must not suggest a check that never runs.
- **One type per version** when a shape changes between runs or versions
  (`AlertLineV1`, `AlertLineV2`). An optional key is one that can be missing
  within a single version.
- **Nothing they open shows a checker error outside the calls section**: the
  rest of `ex` and `snapshot/` are clean, and so is the reference solution.

When a missing type or an error *is* the lesson, leave it in, and name it in
the task comment and `.grade/task.md`.

[type-checks.md](type-checks.md) has, per language, how to name a shape, the
catch-all types and the check command, plus what to do when the real code
wants a third-party class or has errors of its own. Read it before you write
the first file.

### Rules that make it worth doing

- **Real code, not toy code.** Start from the code the session is working on,
  in the snapshot or the edit zone. Use the session's real data shapes for the
  sample input, with values made up.
- **The run proves it.** Every pass criterion is something `out.txt` shows.
  The human writes code and runs it; they never predict output or explain an
  idea in words. Turn any "explain why" into a case whose printed line differs
  before and after the fix.
- **Behaviour, never file state.** No criterion says a file is unchanged, and
  no check hashes a file. When "X stays unchanged" is itself the lesson, prove
  it by behaviour: for example, run one more case through the same code.
- **Minutes-sized.** You write it in a minute, they solve it in 2 to 10. A
  bigger idea becomes `01-<slug>-part-1`, `02-<slug>-part-2`, each building on
  the last.
- **Self-contained.** One command runs it from the exercise folder with no
  secrets, network or warehouse. Inline the dependency list
  (`# /// script` header for uv) so nothing needs installing by hand.
- **Run your own solution first.** The starting `ex.py` must fail `check.py`,
  for the reason the challenge names. Then copy the exercise to a throwaway
  folder, put the solution over `ex.py` there (so its `snapshot/` imports
  work) and run `check.py`: it must pass. An exercise that already passes
  teaches nothing.
- **Then check the types, and again after the cold read**:
  `uv run "${CLAUDE_SKILL_DIR}/scripts/check_types.py" <exercise folder>`. It
  runs the type checker, searches for catch-all types, lists the errors in the
  calls section apart from the rest, and reports any helper file in `snapshot/`
  that is not a copy of real code. Hand over on exit 0. On `NOT CHECKED`, or
  when neither `uv` nor `python3` is there, run that language's command from
  [type-checks.md](type-checks.md) instead, or read the files once more against
  "Shapes" below and say at handover that no type checker ran. The only lines
  allowed to remain are the ones the task names as the lesson.

### .grade/task.md

The grader's spec. Write it for an agent that has never seen the session:

```
# <NN-slug>: <one-line goal>
Concept: <the fundamental, one line>
Story: <the job, the bad day and the step the learner writes, in 2 or 3 sentences>
Learn: <the same links and codebase places as the README>
Run: uv run ex.py 2>&1 | tee out.txt
Pass when:
- <criterion the output shows>
- <criterion the code shows, if any, such as "uses a BaseModel">
Fake: <what is injected into the snapshot, and the real thing it stands in for>
Out of scope: <the Don't-worry-about items, and types the learner adds; never fail on these>
Common misses: <likely wrong turns and the hint for each>
```

### .grade/lesson.json

The card the learner picks the day's lesson from. Write it with `task.md`,
for every exercise, wrap-up included. Plain short prose, no markdown inside
the strings. Every field is optional: leave out what you do not know rather
than guess.

```json
{
  "version": 1,
  "principle": "<the software or data engineering principle, one sentence>",
  "pattern": "<the first principle, paradigm, pattern or method, by name, plus a few words on what it is>",
  "origin": {
    "project": "<the project in plain words>",
    "repo": "<owner/name from `git remote get-url origin`; leave out when there is no remote>",
    "createdAt": "<today, YYYY-MM-DD>",
    "story": "<1 to 3 sentences: what the session was doing and the moment that called for this exercise>"
  },
  "prerequisites": ["<NN-slug of an exercise in this topic, topic/NN-slug, or a plain-text skill>"],
  "nodes": ["<roadmap node ids this exercise counts toward>"],
  "buildsOn": ["<roadmap node ids it leans on, each with a pass>"],
  "introduces": ["<roadmap node ids it is the first to teach>"],
  "difficulty": "intro | core | stretch",
  "minutes": 10,
  "tags": ["<lowercase-words>"]
}
```

- `principle` is the why that outlives this codebase ("make every load safe
  to run twice"); `pattern` is the named how ("compare-and-swap on the object
  version"). They are not the same sentence twice.
- `origin` comes from this session, never from the template. `repo` is the
  remote of the repo the session works in, not the one holding the exercise
  if they differ; `project` is what that repo is for, in the words the
  session uses; `createdAt` is `date +%F` today; `story` names the real task
  and the real moment the human hesitated.
- `difficulty`: `intro` is one idea, guided; `core` is one idea in real code;
  `stretch` joins several ideas. A wrap-up is always `stretch`, and its
  `prerequisites` list the small exercises it builds on.
- `nodes`, `buildsOn` and `introduces` hold ids copied from `IDS` in the brief,
  never sentences and never invented. Leave all three out when there is no
  roadmap. When the card already exists, add these and keep every other field.
- `minutes` is your honest estimate for the learner, not for you.
- Never put secrets, credentials, personal contact details or customer data
  in any field.

### .grade/check.py

Optional but preferred: it turns the output criteria into facts. It runs
`ex.py` itself (never trusting a stale `out.txt`), prints one line per
criterion as `PASS <criterion>` or `MISS <criterion>`, and exits 0 only when
all pass. It checks behaviour, never the exact text of the code or a file
hash, so any correct approach passes. A check that has to parse the code looks
in `ex.*` and in `snapshot/`, as `templates/check.py` does.
