# Grade in chat

`teach` is the command named in `SKILL.md`.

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

After a pass, see "After a pass" in `handover.md`.
