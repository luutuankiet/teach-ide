# The story and the README

Copy the shape of `templates/README.md`.

- **Every exercise has a `README.md` at its root**: the page that grounds the
  human before they touch code. It answers four things: what is going on in the
  program this was cut from, what fundamental this teaches and why it matters,
  what to read to be able to do it, and where the same idea lives in the code
  they work in. **Open exercise** shows the file named on the `Entrypoint:`
  line, so keep that line exact.
  - **`The story`**: the full story, as described below, before anything else.
  - **`What you'll learn`**: the fundamental by name, in 2 to 4 plain
    sentences, with a tiny before/after example. Then one sentence on why it
    matters in this session's code.
  - **`Follow the data`**: first which file to edit and, if there is a
    snapshot, which file to read, what is fake in it, and that they may write
    their solution there too. Then one line per
    step with the function, the type in and the type out.
  - **`Read first`**: 2 to 4 links, best source first. Start with the official usage docs or the spec. Then
    one blog or walkthrough that shows the idea used for real, ideally by its
    author or a known practitioner. Each link gets one line on what to read
    there (a section name, a question to keep in mind). `build-check.md`
    checks every URL later; only `ok` or `replaced` links stay in.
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

## The story: the learner arrives cold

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
