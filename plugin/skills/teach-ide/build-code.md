# ex.py and snapshot/

Copy the shape of `templates/ex.py`.

## ex.py: what the human sees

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

## The calls: the learner's IDE comes first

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

## snapshot/: the real code as one readable file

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

## Shapes: the learner can see the data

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
