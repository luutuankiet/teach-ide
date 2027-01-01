# /// script
# dependencies = []
# ///
# Does the request model reject bad payloads where they enter?
# Lives at <exercise>/.grade/check.py. Prints PASS or MISS per criterion; exit 0 only when all pass.
import ast
import subprocess
import sys
from pathlib import Path

EXERCISE_DIR = Path(__file__).resolve().parent.parent
EXERCISE_FILE = EXERCISE_DIR / "ex.py"
SNAPSHOT_DIR = EXERCISE_DIR / "snapshot"  # optional; the learner may write their code here too
RUN_COMMAND = ["uv", "run", "--quiet", str(EXERCISE_FILE)]


# Step 1: run the attempt now; a stale out.txt proves nothing
def run_exercise() -> str:
    result = subprocess.run(RUN_COMMAND, cwd=EXERCISE_DIR, capture_output=True, text=True, timeout=120)
    return result.stdout + result.stderr


# Step 2: read what the code is built from, for criteria the output cannot show
def base_class_names(class_name: str) -> list[str]:
    names: list[str] = []
    for source_file in [EXERCISE_FILE, *sorted(SNAPSHOT_DIR.rglob("*.py"))]:
        for node in ast.walk(ast.parse(source_file.read_text())):
            if isinstance(node, ast.ClassDef) and node.name == class_name:
                names.extend(ast.unparse(base) for base in node.bases)
    return names


# Step 3: one line per criterion from the Goal in the top comment
def main() -> int:
    output = run_exercise()
    criteria = [
        ("IncomingRequest is a pydantic BaseModel", any("BaseModel" in name for name in base_class_names("IncomingRequest"))),
        ("good payload accepted", "good: run_time=2026-12-14T00:00:00" in output),
        ("typo payload rejected with ValidationError", "typo: rejected (ValidationError)" in output),
        ("wrong_type payload rejected with ValidationError", "wrong_type: rejected (ValidationError)" in output),
    ]
    for label, met in criteria:
        print(f"{'PASS' if met else 'MISS'} {label}")
    return 0 if all(met for _, met in criteria) else 1


if __name__ == "__main__":
    sys.exit(main())
