---
name: teach-ide
description: Turns a design fork or shaky fundamental into tiny code exercises the human solves in their own editor and an AI grades, and keeps a roadmap of what they have proven. Use when the human asks "why this way", hesitates on a concept, picks between designs they cannot yet judge, asks for an exercise, a drill, practice or "the fundamentals behind this task", or says "my roadmap", "what should I learn next" or "add a topic to my roadmap".
---

# teach-ide: learning, from roadmap to exercise

The human learns by writing real code, running it and seeing the output prove
the idea, not by watching you. So when a *fundamental* blocks them, pause the
main work, offer small exercises cut from this session's code, and let them
solve what they pick.

`teach` in these files stands for this command, written out in full:

    "${CLAUDE_SKILL_DIR}/scripts/teach"

Add `--project <project>` when the current folder is not the project.

## Look first, then take one path

    teach brief --topic <concept>
    teach search <subject words>

`brief` says what they have proven in any project, at what pace, what is
unfinished and what comes next. Offer to resume before you build. `search`
lists their exercises and roadmap topics on a subject. Run them before you
advise, once per concept. Grep only when `search` finds nothing.

Then read only the file for your path, in `${CLAUDE_SKILL_DIR}`:

| the human wants | read |
|---|---|
| where they stand, what to learn next | `roadmap.md` sections 1, 2 and 4 |
| a roadmap, or a topic added, changed or removed | `roadmap.md` section 3 |
| an exercise, a drill, help with a design fork, or a group for a task | `offer.md` |
| the exercise they just picked | `build.md` |
| to start on a finished exercise, or to go on after a pass | `handover.md` |
| their solution graded in this chat | `grade-in-chat.md` |
| what this session taught them | `look-back.md` |

## Always

- Offer, never impose, and wait for their pick before you build.
- Only a grader pass is proof. Never mark anything done from a claim, a chat or
  your impression.
- Name an exercise only by the title `teach` printed, with its link copied as
  printed. Never invent either. One not built yet is an idea, without a link.
- Never build from memory: the editor and the grader read exact file names.
- If `teach` says there is no Node.js, tell the human once and carry on: use
  `~/dev/exercises/<repo name>/<YYYYMMDD>/teaching-exercises`, copy `grader-prompt.md` to
  `.grade/prompt.md` and write `.grade/root.json`
  (`{"version":1,"root":"<full repo path>","within":""}`) yourself, skip the roadmap and check the exercise by hand.
