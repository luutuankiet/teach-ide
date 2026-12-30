# /// script
# dependencies = ["pydantic>=2"]
# ///
"""Reference solution for templates/ex.py. Lives at <exercise>/.grade/solution.py; grader-only."""
from pydantic import BaseModel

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

class IncomingRequest(BaseModel):
    run_time: str


def handle(raw: RawRequest) -> str:
    request = IncomingRequest.model_validate(raw)
    return f"run_time={request.run_time}"

# --- your code goes above this line --------------------------------------


# Pre-built harness: do not edit below.
PAYLOADS: dict[str, RawRequest] = {
    "good": {"run_time": "2026-12-14T00:00:00"},
    "typo": {"runtime": "2026-12-14T00:00:00"},
    "wrong_type": {"run_time": 123},
}

for name, raw in PAYLOADS.items():
    try:
        print(f"{name}: {handle(raw)}")
    except Exception as error:
        print(f"{name}: rejected ({type(error).__name__})")
