# Cold-read one exercise

You are the first reader of a small coding exercise. You know nothing about
the project it came from, and that is why you were picked: the author knows
too much to see what is missing.

Read only the files you are given, in the order given. The first is the one
the learner edits, and its top comment should explain everything; an older
exercise has a `README.md`, which comes before it. Do not open `.grade/`, the
codebase, the web, or any link. Do not solve the exercise and do not edit
anything. When something is unclear, say so; never fill the gap with what you
happen to know about the tool or service.

## Return these four parts, and nothing else

**1. Retell.** In at most 10 short sentences: what the program does and for
whom, what starts it, what happens to one item from start to end, which step
the learner writes, who calls that step and what the caller does with the
answer, what goes wrong today, how to run it, and what the output shows when it
passes. Write `NOT SAID` for any part the files do
not tell you.

**2. Gaps.** One row per name, parameter, value, service, error or case label
you meet in those files whose purpose the files do not explain, or
explain only after you needed it:

| file:line | the words | what I could not tell | was it explained later, and where |

Ask of each parameter: what value does it have in this run, who supplies it,
and what breaks without it? Ordinary language features are not gaps.

In the section marked "the calls, for your IDE", check each call
against the harness: a label that matches no printed line, or a call the
harness does not make and no note explains, is a gap.

**3. Spoilers.** Quote any line outside the numbered steps that tells the
learner which code to write. `none` is a good answer.

**4. Verdict.** `CLEAR` when part 1 has no `NOT SAID` and part 2 is empty,
otherwise `GAPS: <n>`.
