# The files in .grade/

Copy the shape of `templates/check.py` and `templates/solution.py`.

## .grade/task.md

The grader's spec. Write it for an agent that has never seen the session:

```
# <NN-slug>: <one-line goal>
Concept: <the fundamental, one line>
Story: <the job, the bad day and the step the learner writes, in 2 or 3 sentences>
Learn: <the same links and codebase places as the top comment>
Run: uv run ex.py 2>&1 | tee out.txt
Pass when:
- <criterion the output shows>
- <criterion the code shows, if any, such as "uses a BaseModel">
Fake: <what is injected into the snapshot, and the real thing it stands in for>
Out of scope: <the Don't-worry-about items, and types the learner adds; never fail on these>
Common misses: <likely wrong turns and the hint for each>
```

## .grade/lesson.json

The card the learner picks the day's lesson from. Write it with `task.md`,
for every exercise, wrap-up included. Plain short prose, no markdown inside
the strings. Always write `entry`; every other field is optional: leave out
what you do not know rather than guess.

```json
{
  "version": 1,
  "entry": "ex.py",
  "principle": "<the software or data engineering principle, one sentence>",
  "pattern": "<the first principle, paradigm, pattern or method, by name, plus a few words on what it is>",
  "origin": {
    "project": "<the project in plain words>",
    "repo": "<owner/name from `git remote get-url origin`; leave out when there is no remote>",
    "createdAt": "<today, YYYY-MM-DD>",
    "story": "<1 to 3 sentences: what the session was doing and the moment that called for this exercise>"
  },
  "prerequisites": ["<NN-slug of an exercise in this topic, topic/NN-slug, or a plain-text skill>"],
  "nodes": ["<roadmap node ids this exercise counts toward>"],
  "skills": ["<ids from teach brief --skills, at most 4>"],
  "buildsOn": ["<roadmap node ids it leans on, each with a pass>"],
  "introduces": ["<roadmap node ids it is the first to teach>"],
  "difficulty": "intro | core | stretch",
  "minutes": 10,
  "tags": ["<lowercase-words>"]
}
```

- `entry` is the file the learner opens first, relative to the exercise folder
  and with `/` (`models/tills.sql`).
- `principle` is the why that outlives this codebase ("make every load safe
  to run twice"); `pattern` is the named how ("compare-and-swap on the object
  version"). They are not the same sentence twice.
- `origin` comes from this session, never from the template. `repo` is the
  remote of the repo the session works in, not the one holding the exercise
  if they differ; `project` is what that repo is for, in the words the
  session uses; `createdAt` is `date +%F` today; `story` names the real task
  and the real moment the human hesitated.
- `difficulty`: `intro` is one idea, guided; `core` is one idea in real code;
  `stretch` joins several ideas. A wrap-up is always `stretch`, and its
  `prerequisites` list the small exercises it builds on.
- `nodes`, `buildsOn` and `introduces` hold ids copied from `IDS` in the brief,
  never sentences and never invented. Leave all three out when there is no
  roadmap. When the card already exists, add these and keep every other field.
- `minutes` is your honest estimate for the learner, not for you.
- Never put secrets, credentials, personal contact details or customer data
  in any field.

## .grade/check.py

Optional but preferred: it turns the output criteria into facts. It runs
`ex.py` itself (never trusting a stale `out.txt`), prints one line per
criterion as `PASS <criterion>` or `MISS <criterion>`, and exits 0 only when
all pass. It checks behaviour, never the exact text of the code or a file
hash, so any correct approach passes. A check that has to parse the code looks
in `ex.*` and in `snapshot/`, as `templates/check.py` does.
