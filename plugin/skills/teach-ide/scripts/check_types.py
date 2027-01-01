# /// script
# dependencies = []
# ///
# Does this exercise open without checker errors, does every payload have a named shape,
# and is every code file in snapshot/ a copy of real code rather than a separate helper?
# Errors inside the calls section are listed apart: the author compares them with the cases.
# Usage: uv run check_types.py <exercise folder>
# Exit 0: clean. Exit 1: problems printed. Exit 2: something was NOT CHECKED; type-checks.md has the command.
import ast
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

# Fixed versions, downloaded when the machine has none of its own.
TY_FALLBACK = ["uvx", "ty@1.3.0"]
TSC_FALLBACK = ["npx", "-y", "--prefer-offline", "-p", "typescript@7.0.2", "tsc"]

PYTHON = {".py", ".pyi"}
TYPESCRIPT = {".ts", ".tsx", ".mts"}
JAVASCRIPT = {".js", ".jsx", ".mjs"}
DATA = {".md", ".txt", ".json", ".jsonl", ".csv", ".tsv", ".yaml", ".yml", ".toml", ".lock", ".log", ".mod", ".sum", ".typed"}
CALLS_START = "the calls, for your IDE"
CALLS_END = "end of the calls"
# Errors the author never means: broken code, or an import that hides the real errors.
NEVER_INTENDED = r"invalid-syntax|import-not-found|unresolved-import|error TS(?:1\d{3}|2307|2792)\b"
# Where an error is: "ex.py:12:5: error" from ty, "ex.ts(12,5): error" from tsc.
LOCATION = re.compile(r"^(.+?)[:(](\d+)[:,]\d+")
# A note commented twice marks a section whose calls are commented out too.
COMMENTED_NOTE = re.compile(r"^\s+(?:# #|// //)", re.MULTILINE)
SKIPPED_FOLDERS = {"node_modules", "__pycache__", "target"}

TS_CATCH_ALL = r"(?:[:<|,(=&]|\bas)\s*(?:any|object|Object|Function)\b|^(?:export )?(?:const|let) \w+ = [\[{]"
JS_CATCH_ALL = r"@(?:type|param|returns?|property|prop)\s+\{[^}]*(?:\bany\b|\b[Oo]bject\b|\bArray\b(?!<)|\*)"
CATCH_ALL = {
    **dict.fromkeys(TYPESCRIPT, TS_CATCH_ALL),
    **dict.fromkeys(JAVASCRIPT, JS_CATCH_ALL),
    ".go": r"\bany\b(?!\])|interface\{\}",
    ".rs": r"\bdyn Any\b|\bValue\b",
    ".java": r"\bObject\b|\b(?:Map|List)\b(?!\s*[<.;])",
}


# Step 1: every code file the learner can open, relative to the exercise
def learner_files(folder: Path) -> list[Path]:
    files = []
    for path in sorted(folder.rglob("*")):
        relative = path.relative_to(folder)
        hidden = any(part.startswith(".") or part in SKIPPED_FOLDERS for part in relative.parts)
        if path.is_file() and not hidden and path.suffix not in DATA:
            files.append(relative)
    return files


# Step 2: the checker behind the editor; returns (problems, files it did not cover)
def run(command: list[str], folder: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(command, cwd=folder, capture_output=True, text=True)


def read_lesson(folder: Path) -> dict[str, object]:
    try:
        lesson = json.loads((folder / ".grade" / "lesson.json").read_text())
    except (OSError, ValueError):
        return {}
    return lesson if isinstance(lesson, dict) else {}


def lesson_entry(folder: Path) -> Path | None:
    """The card's `entry`, or None when it is missing, no file, or outside the exercise."""
    entry = read_lesson(folder).get("entry")
    if not isinstance(entry, str) or not entry or Path(entry).is_absolute():
        return None
    target = (folder / entry).resolve()
    return Path(entry) if target.is_file() and target.is_relative_to(folder.resolve()) else None


def entrypoint(folder: Path) -> str:
    if entry := lesson_entry(folder):
        return entry.as_posix()
    readme = folder / "README.md"  # older exercises name the file there
    named = re.search(r"^Entrypoint:\s*(\S+)", readme.read_text(), re.MULTILINE) if readme.exists() else None
    return named.group(1) if named else "ex.py"


def check_python(folder: Path, files: list[Path]) -> tuple[list[str], list[Path]]:
    script = entrypoint(folder)
    command = ["ty"] if shutil.which("ty") else list(TY_FALLBACK)
    roots = '[".", "snapshot"]' if (folder / "snapshot").exists() else '["."]'
    command += ["check", "--output-format", "concise", "--config", f"environment.root={roots}"]
    if (folder / script).exists() and "# /// script" in (folder / script).read_text():
        synced = run(["uv", "sync", "--quiet", "--script", script], folder)
        if synced.returncode != 0:
            return [f"uv could not build the environment of {script}: {synced.stderr.strip()}"], files
        command += ["--python", run(["uv", "python", "find", "--script", script], folder).stdout.strip()]
    # Named one by one: ty silently skips gitignored files it has to discover.
    result = run([*command, *map(str, files)], folder)
    return ([] if result.returncode == 0 else (result.stdout + result.stderr).splitlines() or ["ty failed without a message"]), []


def check_typescript(folder: Path, files: list[Path]) -> tuple[list[str], list[Path]]:
    if not (folder / "tsconfig.json").exists():
        return ["tsconfig.json is missing: add the one from type-checks.md"], files
    command = ["tsc"] if shutil.which("tsc") else TSC_FALLBACK
    result = run([*command, "--noEmit", "--pretty", "false", "--listFiles", "-p", "."], folder)
    lines = result.stdout.splitlines()
    covered = {Path(line).resolve() for line in lines if line.startswith("/")}
    missed = [file for file in files if (folder / file).resolve() not in covered]
    errors = [line for line in lines if not line.startswith("/")]
    return ([] if result.returncode == 0 else [*errors, *result.stderr.splitlines()] or ["tsc failed without a message"]), missed


# Step 3: fakes live inside the copied file; an empty file (a package marker) is fine
def helper_files(folder: Path, files: list[Path]) -> list[str]:
    snapshots = [file for file in files if file.parts[0] == "snapshot"]
    sources = {file: (folder / file).read_text() for file in snapshots}
    helpers = [file for file, source in sources.items() if source.strip() and "Copied from" not in source]
    return [f"{file}: no 'Copied from' line: move a fake into the file that uses it, or name the source" for file in helpers]


# Step 4: catch-all types everywhere but the edit zone, which stays as it is in the session
def edit_zone(source: str) -> set[int]:
    lines, inside = set(), False
    for number, line in enumerate(source.splitlines(), start=1):
        inside = (inside or "your code goes below this line" in line) and "your code goes above this line" not in line
        if inside:
            lines.add(number)
    return lines


def python_catch_alls(source: str) -> set[int]:
    tree = ast.parse(source)
    typed_places: list[ast.AST] = []
    found = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Name) and node.id == "Any":
            found.add(node.lineno)
        for field in ("annotation", "returns", "slice"):
            if isinstance(place := getattr(node, field, None), ast.AST):
                typed_places.append(place)
    for place in typed_places:
        parametrised = {id(node.value) for node in ast.walk(place) if isinstance(node, ast.Subscript)}
        for node in ast.walk(place):
            if isinstance(node, ast.Name) and node.id in {"dict", "list", "Dict", "List"} and id(node) not in parametrised:
                found.add(node.lineno)
    for node in tree.body:
        if isinstance(node, ast.Assign) and isinstance(node.value, (ast.Dict, ast.List)):
            found.add(node.lineno)
    return found


def pattern_catch_alls(source: str, suffix: str) -> set[int]:
    if suffix not in JAVASCRIPT:  # JavaScript keeps its types in comments
        source = re.sub(r"/\*.*?\*/", lambda comment: "\n" * comment.group().count("\n"), source, flags=re.DOTALL)
        source = re.sub(r"//.*", "", source)
    return {n for n, line in enumerate(source.splitlines(), start=1) if re.search(CATCH_ALL[suffix], line)}


def loose_lines(folder: Path, file: Path) -> list[str]:
    source = (folder / file).read_text()
    found = python_catch_alls(source) if file.suffix in PYTHON else pattern_catch_alls(source, file.suffix)
    lines = source.splitlines()
    return [f"{file}:{n}: catch-all or unnamed shape: {lines[n - 1].strip()}" for n in sorted(found - edit_zone(source))]


# Step 5: the calls section, where a wrong call is there on purpose
def calls_section(source: str) -> dict[int, str]:
    """Line number to text, for the lines between the two markers."""
    lines, inside = {}, False
    for number, line in enumerate(source.splitlines(), start=1):
        inside = (inside or CALLS_START in line) and CALLS_END not in line
        if inside:
            lines[number] = line
    return lines


def split_report(folder: Path, report: list[str]) -> tuple[list[str], list[str]]:
    """(problems, errors the learner sees in the calls section)"""
    problems: list[str] = []
    seen: list[str] = []
    bucket = problems
    for line in report:
        if not line.strip() or line.startswith("Found "):
            continue
        if not line.startswith(" "):  # an indented line continues the error above it
            place = LOCATION.match(line)
            file = folder / place.group(1) if place else None
            in_calls = place and file and file.is_file() and int(place.group(2)) in calls_section(file.read_text())
            bucket = seen if in_calls and not re.search(NEVER_INTENDED, line) else problems
        bucket.append(line)
    return problems, seen


def check_calls_form(folder: Path, files: list[Path]) -> list[str]:
    checked = [file for file in files if file.suffix in PYTHON | TYPESCRIPT | JAVASCRIPT]
    sources = {file: (folder / file).read_text() for file in checked}
    with_calls = {file: source for file, source in sources.items() if CALLS_START in source}
    if checked and not with_calls:
        return ["no calls section: add one, see 'The calls' in SKILL.md"]
    problems = []
    for file, source in with_calls.items():
        body = "\n".join(calls_section(source).values())
        if CALLS_END not in source:
            problems.append(f"{file}: the calls section has no '{CALLS_END}' line")
        elif not COMMENTED_NOTE.search(body) and not re.search(r"^\s+(?!#|//|\"\"\"|/?\*)\S", body, re.MULTILINE):
            problems.append(f"{file}: the calls section holds no indented call")
    return problems


def uncomment_calls(source: str) -> str:
    section = calls_section(source)
    if not COMMENTED_NOTE.search("\n".join(section.values())):
        return source
    lines = source.splitlines(keepends=True)
    return "".join(
        re.sub(r"^(\s+)(?:#|//) ?", r"\1", line) if number in section else line for number, line in enumerate(lines, start=1)
    )


# Step 6: every check on one folder
def check_types(folder: Path, files: list[Path]) -> tuple[list[str], list[str], list[Path]]:
    """(problems, errors the learner sees in the calls section, files not checked)"""
    problems: list[str] = []
    seen: list[str] = []
    unchecked = [file for file in files if file.suffix not in PYTHON | TYPESCRIPT | JAVASCRIPT]
    for suffixes, checker in ((PYTHON, check_python), (TYPESCRIPT | JAVASCRIPT, check_typescript)):
        matching = [file for file in files if file.suffix in suffixes]
        if matching:
            report, missed = checker(folder, matching)
            found, in_calls = split_report(folder, report)
            problems += found
            seen += in_calls
            unchecked += missed
    return problems, seen, unchecked


def check_folder(folder: Path) -> tuple[list[str], list[str], list[Path]]:
    files = learner_files(folder)
    problems, seen, unchecked = check_types(folder, files)
    for file in files:
        if file.suffix in PYTHON | CATCH_ALL.keys():
            problems += loose_lines(folder, file)
    problems += helper_files(folder, files) + check_calls_form(folder, files)
    return problems, seen, unchecked if files else [Path("(no code files found)")]


# A throwaway copy of what the learner sees, plus the card, because it names the entry file.
def copy_exercise(folder: Path, copy: Path) -> None:
    shutil.copytree(folder, copy, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".grade", "__pycache__"))
    if lesson_entry(folder):
        (copy / ".grade").mkdir()
        shutil.copy(folder / ".grade" / "lesson.json", copy / ".grade")


# Step 7: a section that has to stay commented out, uncommented in a throwaway copy
def check_commented_calls(folder: Path) -> tuple[list[str], list[str]] | None:
    files = [file for file in learner_files(folder) if file.suffix in PYTHON | TYPESCRIPT | JAVASCRIPT]
    commented = [file for file in files if uncomment_calls((folder / file).read_text()) != (folder / file).read_text()]
    if not commented:
        return None
    with tempfile.TemporaryDirectory(dir=folder.parent, prefix=".calls-check-") as scratch:
        copy = Path(scratch)
        copy_exercise(folder, copy)
        for file in commented:
            (copy / file).write_text(uncomment_calls((copy / file).read_text()))
        problems, seen, _ = check_types(copy, files)
        return problems, seen


# The reference solution is checked in place of the files it solves, in a throwaway copy beside the exercise.
def check_solution(folder: Path) -> tuple[list[str], list[str], list[Path]]:
    solutions = sorted((folder / ".grade").glob("solution*"))
    if not solutions:
        return [], [], [Path(".grade/solution (missing)")]
    with tempfile.TemporaryDirectory(dir=folder.parent, prefix=".solution-check-") as scratch:
        copy = Path(scratch)
        copy_exercise(folder, copy)
        if solutions[0].is_dir():
            shutil.copytree(solutions[0], copy, dirs_exist_ok=True)
        else:
            entry = lesson_entry(folder)
            solved = entry if entry and entry.suffix == solutions[0].suffix else f"ex{solutions[0].suffix}"
            shutil.copy(solutions[0], copy / solved)
        return check_folder(copy)


def main() -> int:
    if len(sys.argv) != 2 or not Path(sys.argv[1]).is_dir():
        print("usage: check_types.py <exercise folder>")
        return 2
    folder = Path(sys.argv[1]).resolve()
    failed = skipped = False
    for label, check in (("what the learner opens", check_folder), ("reference solution", check_solution)):
        problems, seen, unchecked = check(folder)
        print(f"{'PROBLEMS' if problems else 'NOT CHECKED' if unchecked else 'CLEAN'}: {label}")
        print("".join(f"  {problem.strip()}\n" for problem in problems), end="")
        print("".join(f"  NOT CHECKED {file}: run its command from type-checks.md\n" for file in unchecked), end="")
        print("".join(f"  in the calls section: {line.strip()}\n" for line in seen), end="")
        failed, skipped = failed or bool(problems), skipped or bool(unchecked)
    commented = check_commented_calls(folder)
    if commented:
        problems, seen = commented
        print(f"{'PROBLEMS' if problems else 'READ THESE'}: the calls are commented out; uncommented, the checker says")
        print("".join(f"  {problem.strip()}\n" for problem in problems), end="")
        print("".join(f"  in the calls section: {line.strip()}\n" for line in seen), end="")
        failed = failed or bool(problems)
    return 1 if failed else 2 if skipped else 0


if __name__ == "__main__":
    sys.exit(main())
