# /// script
# dependencies = ["pydantic>=2"]
# ///
"""
The story
  A scheduler starts our sales report every night. It sends the report
  program one small JSON request that says which night to report on.
    1. At midnight the scheduler sends {"run_time": "2026-12-14T00:00:00"}.
    2. handle() is the front door: it receives the request and passes the
       run time on.
    3. The report program selects the sales for that run time.
    4. The store managers read the report at 07:00.

  The bad day: someone edits the schedule by hand and types "runtime" instead
  of "run_time". Nothing complains. Step 2 finds no run_time and passes on
  None, step 3 selects nothing, and the managers open an empty report. The
  mistake was made in step 1 but is only noticed in step 4.

  You are here: step 2. The scheduler calls handle() with whatever JSON it was
  given. It needs an answer right away: is this request usable or not?

Challenge: make a bad request fail loudly, at the front door.

  1. Replace the IncomingRequest TypedDict with a pydantic BaseModel
     (same field: run_time: str).
  2. In handle(), build the model from the raw dict and return
     f"run_time={...}" from it.
  3. Run it yourself and read the output before pressing "Check solution".

Run it yourself:
  cd into this folder, then:
    uv run ex.py 2>&1 | tee out.txt
  - uv reads the "# /// script" header above and installs pydantic for this
    run only. No uv? https://docs.astral.sh/uv/getting-started/installation/
  - 2>&1 keeps error output; tee shows it and saves it to out.txt.
  - Before your change you should see "typo: run_time=None": that is the bug.

Pass when out.txt shows the good payload accepted and BOTH bad payloads
"rejected (ValidationError)".
<With a snapshot, add: Editing snapshot/ is fine too: your code counts in
either place.>

Learn: validating data where it enters the program. Links in README.md.

Don't worry about custom error messages or datetime parsing yet.
Docs and search are fine.
"""
from typing import TypedDict, cast

# Shapes: what the data looks like at each step. Read these first.
# The request as it arrives: parsed JSON that nobody has checked yet, so any
# key can be there. A correct one has exactly "run_time", an ISO 8601 string.
RawRequest = dict[str, str | int]


# --- the calls, for your IDE ---
# Read what the checker says about each call. Red lines here are expected.
# Nothing calls try_calls(), so no line in it can break your run.
def try_calls() -> None:
    """The harness below makes the same calls in a loop."""
    # good
    IncomingRequest(run_time="2026-12-14T00:00:00")
    handle({"run_time": "2026-12-14T00:00:00"})

    # typo
    IncomingRequest(runtime="2026-12-14T00:00:00")
    # The checker is silent on the next line: a raw dict may hold any key.
    handle({"runtime": "2026-12-14T00:00:00"})

    # wrong_type
    IncomingRequest(run_time=123)
    # Silent again, for the same reason.
    handle({"run_time": 123})
# --- end of the calls ---


# --- your code goes below this line --------------------------------------

class IncomingRequest(TypedDict):
    run_time: str


def handle(raw: RawRequest) -> str:
    request = cast(IncomingRequest, raw)  # a promise to the editor; nothing checks it
    return f"run_time={request.get('run_time')}"

# --- your code goes above this line --------------------------------------


# Pre-built harness: do not edit below.
# Three requests the scheduler could send.
PAYLOADS: dict[str, RawRequest] = {
    "good": {"run_time": "2026-12-14T00:00:00"},  # a normal night
    "typo": {"runtime": "2026-12-14T00:00:00"},   # the bad day: key typed by hand
    "wrong_type": {"run_time": 123},              # right key, but not a date string
}

for name, raw in PAYLOADS.items():
    try:
        print(f"{name}: {handle(raw)}")
    except Exception as error:
        print(f"{name}: rejected ({type(error).__name__})")
