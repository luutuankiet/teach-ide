# The story and the top comment

Copy the shape of `templates/ex.py`.

- **One file holds everything the learner reads**: the top comment of the file
  they edit. Write no `README.md`. `entry` in `.grade/lesson.json` names that
  file, and **Open exercise** shows it. An older exercise with a README and its
  `Entrypoint:` line still works, so leave it as it is.
- A wrap-up, or any exercise with more than one file to edit: `entry` is the
  file to open first, and its `Goal` lists the files in the order to open them,
  each with its TODO in one line. `.grade/task.md` lists every file the grader
  must read. `.grade/solution/` holds the finished files with the same paths,
  instead of one `solution.py`. Its `Read first` links back to the small
  exercises it builds on, as well as to the docs.

## The story: the learner arrives cold

Treat the learner as someone who has never seen this project, even when they
sat in the session. Types say what a value looks like; the story says why it
exists. Without it they meet `delimiter="/"` or `generation=11` and have to
stop and ask you. So the full story stands at the top of the file, before any
step or code. Each exercise carries its own: never "as in 01".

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
Story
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

## The top comment

Four headings, spelled exactly so and in this order, each alone on its line,
with the text below indented two spaces. Say every fact once.

1. **`Story`**: the full story, as described above.
2. **`Goal`**, in this order:
   - the fundamental by name and why it matters in this session's code, in 1 or
     2 sentences, with a tiny before/after example;
   - with a snapshot or several files: which file to edit, which to read, what
     is fake, and that code written in `snapshot/` counts too;
   - lab setup, if any, then 1 to 5 numbered steps, each opening with a verb
     ("Replace", "Build", "Run");
   - the exact commands, ready to paste, output kept:
     `uv run ex.py 2>&1 | tee out.txt`. Say where to run from, the tool it needs
     and how to get it (`uv`, `node`, `duckdb`), and what each argument or flag
     does. If the harness takes arguments, show one example run with them;
   - what they see before the change, and what the output must show to pass;
   - last, "Don't worry about X yet" for every tempting side quest, and "Docs
     and search are fine."
3. **`Read first`**: 2 to 4 links. The first source comes first: official usage
   docs or the spec. Then one blog or walkthrough that shows the idea used for
   real, ideally by its author or a known practitioner. Each gets one line on
   what to read there (a section name, a question to keep in mind). `build-check.md`
   checks every URL later; only `ok` or `replaced` links stay in.
4. **`In your codebase`**: 1 or 2 repo-relative `path:line` places, each with one
   line on what to look at. Leave the heading out only when there is none.

It is plain text, not Markdown: no `**`, no `#` headings, no backtick fences.
Lines hold at most 80 characters, except a URL or command that cannot be split.
Every line of code, command or sample output starts with `│ ` after the
indentation and keeps its own indentation behind it. Use the file's own comment
syntax, with the opening and closing mark each alone on a line. Lines that must
come first (a shebang, `# /// script`) stay above it. Reword what would break
the comment; never drop it.

| file | comment | its text must not hold |
|---|---|---|
| Python | module docstring | `"""`; a backslash, unless it opens with `r"""` |
| JS, TS and others with it | `/* */` | `*/` |
| plain SQL | `/* */` | `*/`, and `/*`, because comments nest there |
| SQL with Jinja (dbt) | `{# #}`: dbt runs Jinja inside an SQL comment | `#}` |
| shell | `: <<'TASK'` to `TASK`, quoted, under the shebang | `TASK` alone on a line |
| YAML, TOML, Dockerfile, Caddyfile | `#` lines, then an empty line | |
