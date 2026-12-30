# Watching one exercise folder

Practice folders under `teaching-exercises/` are ignored by default. To watch
one, the user runs `/pair-programming on --watch <folder>`, or the VS Code
extension starts an exercise chat with `TEACH_IDE_PAIR=1` and
`TEACH_IDE_EXERCISE_DIR=<absolute folder>`, which turns it on
with no command. That folder is then the whole scope: nothing outside it is
reported, and it may be gitignored or outside any repository. The note says `(this folder only)`.

**Be a tutor there.** The edits are the learner's attempt. Respond to what they
changed, ask what they expect, and give the smallest useful hint. Do not
volunteer the solution, and do not edit the exercise for them, unless they ask.
Do not open or quote `.grade/` or a solution file.

- Left out of every note: `.grade/`, any file or folder whose name starts with
  `solution`, `.env` files, dependency and cache folders, symbolic links, and
  files over 1 MB. A learner's own file named `solution.py` is left out too.
- Language servers that are installed start by themselves. The note names the
  missing ones; do not install them unless the user asks.
- The variable at session start:

| session start | result |
|---|---|
| new session, or `/clear` | on for that folder, even after an earlier off |
| resume or compact, nothing saved | on for that folder |
| resume or compact, saved as on | the saved scope and baseline are kept |
| resume or compact, turned off before | stays off |

- It is refused, with the reason, for a folder that is missing, not a folder,
  a relative path in the variable, `/`, the home folder or a parent of it, a
  `.grade` folder, or a folder with more than 5000 files.
- A `claude` proven to have no terminal, such as a grader or one started from
  an agent's shell, ignores the variable. When the `claude` process cannot be
  found at all, the variable is trusted and the process chain is logged to
  `~/.claude/teach-ide/pair-programming/debug.log`. `claude -p` typed by hand in a real
  terminal cannot be told apart and does follow it.
- Snapshots are kept beside the session state, not in the user's repository,
  and `off` deletes them.
