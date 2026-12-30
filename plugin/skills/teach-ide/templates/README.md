# 01-loud-typo: make a misspelt request key fail where it enters
Entrypoint: ex.py

## The story

A scheduler starts our sales report every night. It sends the report program
one small JSON request that says which night to report on.

1. At midnight the scheduler sends `{"run_time": "2026-12-14T00:00:00"}`.
2. `handle()` is the front door: it receives the request and passes the run
   time on.
3. The report program selects the sales for that run time.
4. The store managers read the report at 07:00.

**The bad day.** Someone edits the schedule by hand and types `runtime`
instead of `run_time`. Nothing complains. Step 2 finds no `run_time` and
passes on `None`, step 3 selects nothing, and the managers open an empty
report. The mistake was made in step 1 but is only noticed in step 4.

**You are here:** step 2. The scheduler calls `handle()` with whatever JSON it
was given. It needs an answer right away: is this request usable or not?

## What you'll learn

Validating data where it enters the program. A plain dict, or a `TypedDict`,
accepts any keys at runtime: a typo like `run_tme` slips through, and the
code reads `None` three functions later, far from the mistake. A model that
checks the data at the door turns that silent `None` into an error on the
exact line where the bad data arrived.

```
before:  {"run_tme": "2026-12-14"}  ->  run_time=None, noticed much later
after:   {"run_tme": "2026-12-14"}  ->  ValidationError: run_time missing
```

In this session the request dict is read in several places, so one check at
the entry point protects all of them.

## Follow the data

You edit `ex.py`; the shapes are named at its top. <With a snapshot, add:
`snapshot/<module>.py` is the real code it calls, cut down. The <service> in it
is fake; comments say where. You can solve this in `ex.py` alone, but editing
`snapshot/` is fine: your code counts in either place.>

1. `PAYLOADS` (sample requests): JSON -> `RawRequest`, any keys, unchecked
2. `handle()`: `RawRequest` -> `IncomingRequest`, where `run_time` is promised
3. `handle()` returns: `IncomingRequest` -> `str`, the line that gets printed

## Read first

- Pydantic, Models: https://docs.pydantic.dev/latest/concepts/models/
  read "Basic model usage", then what happens when the data is invalid.
- Python typing, TypedDict: https://docs.python.org/3/library/typing.html#typing.TypedDict
  note that a TypedDict is only a hint; nothing checks it at runtime.
- Parse, don't validate (Alexis King): https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/
  the blog post behind the idea; read up to "The power of parsing" and ask
  yourself where your program first touches the request.

## In your codebase

- <path:line where the session's request dict first arrives>: where this
  check would live.

## Goal

The good payload is accepted, and both bad payloads are rejected where they
enter.

## Run it yourself

```
cd <this folder>
uv run ex.py 2>&1 | tee out.txt
```

Before your change you should see `typo: run_time=None`: that is the bug.

## Pass when

`out.txt` shows the good payload accepted and BOTH bad payloads
`rejected (ValidationError)`.
