# Check it before handover

`teach` is the command named in `SKILL.md`. Do these in order.

## 1. The top comment and the types

Run both now, and again after the cold read. They sit in the same `scripts/`
folder as `teach`, so use that full path:

    uv run "<that scripts folder>/check_comment.py" <exercise folder>
    uv run "<that scripts folder>/check_types.py" <exercise folder>

`check_comment.py` checks the headings, the plain text and that the file still
parses. Exit 0 is clean. On `NOT CHECKED`, parse the file with its own tool. For
dbt it reads only the Jinja, so compile the model as well. Without `uv`, run it
with `python3`.

`check_types.py` runs the type checker, searches for catch-all types, lists the errors in the
calls section apart from the rest, and reports any helper file in `snapshot/`
that is not a copy of real code. Hand over on exit 0. On `NOT CHECKED`, or when
neither `uv` nor `python3` is there, run that language's command from
[type-checks.md](type-checks.md) instead, or read the files once more against
"Shapes" in `build-code.md` and say at handover that no type checker ran. The
only lines allowed to remain are the ones the task names as the lesson.

## 2. Check links without flooding your context

Never fetch a page into your own context to check it. Send all of an
exercise's links in one batch to one cheap subagent (the smallest model),
briefed with the path to [link-check.md](link-check.md), the concept, and the
entries. An entry is a URL or a description of the page you want ("the
pydantic docs page on strict mode"). It returns one table: status, title,
URL, one line. Put only `ok` or `replaced` links in the comment. Local files in
the repo need no check; read the line you cite. Without subagents, check with
`curl` and print only the status, the title and whether the page has an element
with the id after `#`.

## 3. Cold-read it

You know the session, so you cannot see what you left out. When the files are
final, give one fresh subagent on the smallest model the path to
[cold-read.md](cold-read.md) and the paths of the learner's files only:
the entry file first, then `snapshot/`, never `.grade/` and no background from
you. Compare its retelling with the real workflow, fix every gap and spoiler
it lists, and correct whatever it understood wrongly. Run it a second time,
with a new subagent, only if the first found gaps. Fix what the second finds
and stop there. Then run `check_comment.py` and `check_types.py` again.

## 4. Finish

    teach finish <exercise folder>

It keeps the untouched starting files in `.grade/starter/`, runs `check.py` in
a throwaway copy on the starting files (must fail) and on your solution (must
pass), then checks the folder, the lesson card, its node ids and the top
comment for solution lines. It prints only what is wrong. Two things stay with you: the
starting files must fail for the reason the `Goal` names (it shows that
output), and without a `check.py` you run both yourself. Run it only while the
files are untouched, never on files the learner has edited. Fix what it lists
and run it again; hand over only on `ok`. Do not offer the human a restore: nothing reads the starting files yet.
