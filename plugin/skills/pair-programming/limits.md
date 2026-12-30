# Resuming, and limits

## Closing and resuming the session

Pair programming stays on until the user turns it off. Closing the session,
killing it, `claude -c` and `claude --resume` all keep it: the language
servers stop when the session closes and restart when it resumes. On resume a
note says `pair-programming resumed for <repo>`, and the first note after it
holds every edit made while the session was closed, as the usual diff. A
continued session that got a new session id picks the state up from the
session it continues, as long as both are on the same repository. Turning it
off in the new session is final; the old one does not switch it back on.

## Limits worth knowing

- The context-lab plugin has an older pair programming with the same command.
  When both are installed, the typed command is answered by that one only, so
  each change is reported once. Its note then names its own shell command,
  `: pair-programming ...`; use the one the note names.
- Only the git repository the session was in when it was turned on, and only
  files git would see: gitignored files are not tracked, and neither is
  anything inside a `teaching-exercises/` folder (practice exercises, their
  grader and chat runs), unless that folder is watched (`watch.md`).
- `resend` is not an undo: after a rewind that also restored files, it shows
  the difference from report #N's starting point to the files as they are now.
- An edit the user saves while one of your own `Write`, `Edit` or `Bash` calls
  is running is absorbed with your edit and not reported.
- A subagent working in its own worktree edits another folder, so its changes
  never appear here; its report is how you hear about them.
- `/clear` starts a fresh session that does not inherit it; turn it on again
  (an exercise chat in VS Code turns on by itself).
- State older than seven days is removed the next time anyone turns it on.
- Type errors cover files changed since the server started, plus files already
  modified or untracked at that moment; files nobody touched are not checked.
