---
name: pair-programming
description: Turn pair programming on or off for this session; it stays on across exit, claude -c and --resume. While it is on, every edit the user makes in the current git repository, and every edit a subagent makes, reaches the main agent as an exact diff labelled by who made it, so it never has to re-read a file to see what changed. Turning it on also lists the language servers for the repo's languages (ty, tsgo, gopls...), which the agent installs per user and starts, so type errors reach every agent too. Argument on or off; on in a gitignored folder or outside git watches that folder directly; on --watch <folder> watches one exercise folder that is otherwise ignored; resend repeats the last change report after a rewind.
argument-hint: on | off | resend | on --watch <folder>
disable-model-invocation: true
---

# Pair programming

The user ran `/pair-programming $ARGUMENTS`. A hook does the work; this page
tells you what to expect from it.

## Check that it took effect

The hook answers this message with a note that starts
`pair-programming is on for <repo>` (or `is off`, or `not turned on`). If no
such note came with the message, the prompt hook did not run: run this exact
shell command once, and the tool hook turns it on or off instead.

```
: teach-ide pair-programming on
```

(`off` in place of `on` to turn it off, `resend` to repeat the last report. If
the user gave `--watch <folder>`, run `: teach-ide pair-programming on --watch '<folder>'`,
with the folder in quotes.) Tell the user in one line what the note said: on for
which repo and branch, on for one folder and why, off, or why it did not turn on.

If the note's own commands start with `: pair-programming` instead, the older
`context-lab` plugin is the one answering. Use its form, without `teach-ide`,
for every command on this page.

Plain `on` in a folder git cannot see (gitignored, under `teaching-exercises/`,
or not in any repository) watches that folder directly; the note says
`(this folder only, watched directly because ...)`. A repository root or a
tracked subfolder uses the whole repository, as before.

## What arrives while it is on

Every user message opens with one line, `pair-programming is on, watching
<folder>.` Before each of your tool calls and with each user message, a
numbered report starting `pair-programming report #N: changes in <folder>` may
arrive. It holds exact diffs, grouped under one heading per author:

| heading | who changed it |
|---|---|
| `changed by the user (or a shell command)` | the user, or something no subagent logged: a script, a formatter, a subagent's `Bash` |
| `edited by subagent <type>` | that subagent's `Write` or `Edit` left the file exactly as it is now |
| `mixed: the user and subagent <type>` | both touched the file; the diff is the sum of both |
| `HEAD changed: ...` | a commit, branch switch, pull or rebase, as one summary with a `--stat`, never a full diff |

Treat the diff as already read: do not re-read a file just to see what the
note shows. Your own edits are never reported back to you.

## After a rewind

A rewind drops turns from your context, and a report delivered in one of them
goes with it. When no report came with the message, the on line names the last
one: `Last change report: #N (<files>)`. If report #N is not in your context,
run `: teach-ide pair-programming resend` once; it diffs again from where report #N
started. The user can type `/pair-programming resend` too. It covers
everything since report #N started, so an edit you made yourself after it
comes back labelled as the user's.

## Language servers: start them without being asked

The on note ends with `Language servers for this repo`: one line per language
the repo's files use, most files first, each naming the server, whether it was
found, how to install it and the exact line that starts it. Work through the
list straight away, without asking the user:

1. If `command -v <binary>` finds nothing, install it for this user only,
   never with `sudo`. If the install fails, skip that server and say so in one
   line.
2. Run its `: teach-ide pair-programming lsp <command>` line as its own shell command.
   The hook answers `type errors are on`, or `NOT on` and why.
3. Tell the user in one line which servers are on and which were skipped.

After that, notes starting `pair-programming: type errors from` list new (`+`) and
fixed (`-`) errors after each edit. If the user names another server for a
language, use theirs.

## Read only when you need it

| when | file beside this one |
|---|---|
| the user gave `--watch`, or the note says `(this folder only` | `watch.md`, before you answer: you are a tutor there |
| another server, an install the note does not give, `lsp off`, or an odd type error note | `servers.md` |
| a resumed or cleared session, a change that was not reported | `limits.md` |
