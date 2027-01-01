# Build an exercise

Read this once the human has picked. `teach` is the command named in `SKILL.md`.

**Build in a subagent**, one per exercise, so the reading stays out of this
chat. The offer said so, and their pick agreed to it, unless they answered
"build it here". Its prompt holds the absolute path of this file, the `teach`
command written out, and what only you know: the project folder, the topic and
slug, the one fundamental and level, the code it comes from (`path:line`), the
moment that called for it, and the passed exercises and roadmap ids it builds
on. Ask it to return only the exercise path, the run command, the `teach finish`
result and anything not done. Do not read the step files yourself. When it
returns, run `teach check <exercise folder>`, do any step it reports as not
done (often the cold read, step 3 of `build-check.md`), then read `handover.md`.
Tell the human about any step nobody did. Without subagents, or if you are that subagent, go on here.

## Steps

Read each file when you reach its step, not before.

1. `teach new --project <project> --new <topic>/<NN-slug>` makes the folder,
   copies the grader's prompt, records the project and prints the date and repo for the lesson card.
2. `build-story.md`: the story and the top comment of `ex.*`.
3. `type-checks.md`, then `build-code.md`: `ex.*` and `snapshot/`.
4. `build-card.md`: the `.grade/` files.
5. `build-check.md`: top comment, types, links, cold read, `teach finish`.

## The folder

Every exercise follows one folder contract, shared with the teach-ide extension.
It scans for any folder named `teaching-exercises/` and reads it this way, so
keep the names exact:

```
<folder>/<topic>/<NN-slug>/      <folder> ends in teaching-exercises
  ex.py            the file the human edits (ex.<ext> for other languages); its top
                   comment holds everything they read
  snapshot/<module>.py   optional: the session code `ex` imports, cut down,
                   with its fakes and sample data written in
  .grade/task.md   the challenge and the run command, for the grader
  .grade/lesson.json   the lesson card: entry, principle, pattern, origin, level, time, tags
  .grade/check.py  optional facts script; exit 0 = facts pass
  .grade/solution.py   your reference solution, grader-only
  .grade/prompt.md     copied by `teach new`; never change it
  .grade/root.json     the project it is for, written by `teach new`; never change it
  .grade/starter/  the untouched starting files, made by `teach finish`
```

- **Ask where `<folder>` is; never pick it yourself.** `<project>` is the
  folder in the repo that the session works in:

      teach where --project <project>

  It prints the folder, as `teach new` does. All projects share one, outside
  the repo: `~/dev/exercises`, or the one the human chose.
- **In a session inside an exercise**, the project is not the current folder.
  `teach where` run there prints the project the exercise came from; read the
  real code there.
- `<topic>` groups exercises for the progress count (`pydantic`, `sql-windows`);
  `<NN-slug>` is a two-digit order plus a short name (`01-loud-typo`).
- **`<topic>/<NN-slug>` must be new.** Two exercises with the same pair get
  mixed up. `teach new` says `taken` and makes nothing when it is not.
- **Use a language and tools this computer has.** The session's own language
  comes first. Check that the run command works before you build on it: `uv`
  or `python3` for Python, `node` for JavaScript. The files here use Python
  and `uv`; the five regions of `ex.*` work in every language.
- Never create `.grade/attempts.jsonl` yourself. The extension or
  `teach verdict` appends one line per graded or manually completed attempt; no
  file means "not started".
- Always write `.grade/lesson.json`.

## Rules that make it worth doing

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
