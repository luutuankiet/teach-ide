# /// script
# dependencies = ["jinja2>=3", "pyyaml>=6", "sqlglot>=25"]
# ///
# Can the learner do this exercise from the top comment of its entry file alone?
# For new exercises only: one that still has a README.md is reported as a problem.
# Usage: uv run check_comment.py <exercise folder>
# Exit 0: clean. Exit 1: problems printed. Exit 2: wrong usage, or the file's syntax was NOT CHECKED.
import ast
import importlib
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from types import ModuleType

sys.dont_write_bytecode = True  # leave no cache folder in the installed plugin
from check_types import lesson_entry, read_lesson  # noqa: E402

HEADINGS = ["Story", "Goal", "Read first", "In your codebase"]
OPTIONAL_HEADING = "In your codebase"
GUTTER = "│ "
MAX_WIDTH = 80

HASH_SUFFIXES = {".yaml", ".yml", ".toml", ".rb", ".r", ".tf", ".conf"}
HASH_NAMES = {"Dockerfile", "Caddyfile", "Makefile"}
SHELL_SUFFIXES = {".sh", ".bash"}
JINJA_SUFFIXES = {".sql", ".j2", ".jinja"}
NODE_SUFFIXES = {".js", ".mjs", ".cjs"}  # not TypeScript: check_types.py parses that
# Comments nest in these, so an opening mark inside the text swallows the real closing mark.
NESTED_COMMENTS = {".sql", ".rs"}

# Lines that must stay above the comment: shebang, encoding, Dockerfile directive, TS and Go switches, YAML start.
HEADER_LINE = re.compile(r"#!|#.*coding[:=]|# (?:syntax|escape)=|// @ts-|//go:build|---\s*$|%YAML|\s*$")
HEREDOC = re.compile(r": <<(-?)(['\"]?)(\w+)\2\s*$")
SQL_DIALECTS = ["duckdb", "postgres", "bigquery", "snowflake", "tsql", "mysql"]


@dataclass
class Comment:
    lines: list[str]  # the text, without the comment marks
    first: int  # line number of lines[0] in the file
    after: int  # line number of the first line behind the comment


class Broken(Exception):
    """The comment cannot be read; the message says why."""


# Step 1: where the comment starts, below the header lines
def skip_header(lines: list[str]) -> int:
    index, in_script = 0, False
    while index < len(lines):
        line = lines[index]
        if in_script:
            in_script = line.rstrip() != "# ///"
        elif line.startswith("# /// script"):
            in_script = True
        elif not HEADER_LINE.match(line):
            return index
        index += 1
    raise Broken("no top comment: the file holds only header lines")


# Step 2: the comment itself, in the form its file type needs
def block_comment(lines: list[str], start: int, opening: str, closing: str) -> Comment:
    if not lines[start].startswith(opening):
        raise Broken(f"line {start + 1}: the top comment must open with {opening} here, above all code")
    if lines[start].strip() not in {opening, opening + "*"}:
        raise Broken(f"line {start + 1}: put {opening} alone on its line")
    for index in range(start + 1, len(lines)):
        if closing in lines[index]:
            if lines[index].strip() != closing:
                raise Broken(f"line {index + 1}: {closing} inside the text ends the comment here")
            return Comment(lines[start + 1:index], start + 2, index + 2)
    raise Broken(f"the top comment never closes: no {closing}")


def hash_comment(lines: list[str], start: int) -> Comment:
    text = []
    for line in lines[start:]:
        if not line.startswith("#"):
            break
        text.append(line[2:] if line.startswith("# ") else line[1:])
    if not text:
        raise Broken(f"line {start + 1}: the top comment must start here, as lines that open with #")
    return Comment(text, start + 1, start + len(text) + 1)


def heredoc_comment(lines: list[str], start: int, heredoc: re.Match[str]) -> Comment:
    if not heredoc.group(2):
        raise Broken(f"line {start + 1}: quote the heredoc word, or the shell runs what is inside the comment")
    for index in range(start + 1, len(lines)):
        if lines[index] == heredoc.group(3):
            return Comment(lines[start + 1:index], start + 2, index + 2)
    raise Broken(f"the top comment never closes: no line holds only {heredoc.group(3)}")


def python_comment(lines: list[str], start: int) -> Comment:
    opening = 'r"""' if lines[start].startswith('r"""') else '"""'
    comment = block_comment(lines, start, opening, '"""') if opening == '"""' else raw_docstring(lines, start)
    if opening == '"""' and any("\\" in line for line in comment.lines):
        raise Broken('a backslash changes meaning in a docstring: open it with r""" or reword')
    return comment


def raw_docstring(lines: list[str], start: int) -> Comment:
    return block_comment([*lines[:start], lines[start][1:], *lines[start + 1:]], start, '"""', '"""')


def uses_jinja(file: Path, source: str) -> bool:
    return file.suffix in JINJA_SUFFIXES and bool(re.search(r"\{\{|\{%|\{#", source))


def top_comment(file: Path, source: str) -> Comment:
    lines = source.splitlines()
    start = skip_header(lines)
    if file.suffix == ".py":
        return python_comment(lines, start)
    if uses_jinja(file, source):
        return block_comment(lines, start, "{#", "#}")
    if file.suffix in SHELL_SUFFIXES and (heredoc := HEREDOC.match(lines[start])):
        return heredoc_comment(lines, start, heredoc)
    if file.suffix in SHELL_SUFFIXES | HASH_SUFFIXES or file.name in HASH_NAMES:
        return hash_comment(lines, start)
    comment = block_comment(lines, start, "/*", "*/")
    if file.suffix in NESTED_COMMENTS and any("/*" in line for line in comment.lines):
        raise Broken("/* inside the text opens a second comment in this language: reword it")
    return comment


# Step 3: the four headings, and text that belongs to them
def heading_problems(comment: Comment) -> list[str]:
    found = [line.rstrip() for line in comment.lines if line.rstrip() in HEADINGS]
    wanted = [heading for heading in HEADINGS if heading != OPTIONAL_HEADING or heading in found]
    problems = [] if found == wanted else [f"headings are {found}, expected {wanted}"]
    for number, line in enumerate(comment.lines, start=comment.first):
        if line.strip() and not line.startswith("  ") and line.rstrip() not in HEADINGS:
            problems.append(f"line {number}: neither one of the four headings nor indented two spaces: {line.strip()}")
    filled = [line.rstrip() for line in comment.lines if line.strip()]
    for index, line in enumerate(filled):
        if line in HEADINGS and (index + 1 == len(filled) or filled[index + 1] in HEADINGS):
            problems.append(f"nothing under the heading {line}")
    return problems


def stray_headings(comment: Comment, source: str) -> list[str]:
    behind = enumerate(source.splitlines()[comment.after - 1:], start=comment.after)
    return [
        f"line {number}: the heading {line.strip('# ')} stands below the comment, which closed too early"
        for number, line in behind
        if line.strip("# ") in HEADINGS and not line.startswith(" ")
    ]


# Step 4: plain text, in lines that fit
def text_problems(comment: Comment, source: str) -> list[str]:
    problems = []
    whole_lines = source.splitlines()
    for number, line in enumerate(comment.lines, start=comment.first):
        in_gutter = line.lstrip().startswith(GUTTER.strip())
        width = len(whole_lines[number - 1])
        if "```" in line:
            problems.append(f"line {number}: backtick fence: start each code line with '{GUTTER}' instead")
        if not in_gutter and re.search(r"\*\*\w[^*]*\*\*|^\s*#{1,6} \w", line):
            problems.append(f"line {number}: Markdown in a plain-text comment: {line.strip()}")
        if re.search(r"(?<![\w/])README\.md(?!:\d)", line):
            problems.append(f"line {number}: points to a README.md, which new exercises do not have")
        if width > MAX_WIDTH and not in_gutter and "://" not in line:
            problems.append(f"line {number}: {width} characters, the limit is {MAX_WIDTH}")
    return problems


# Step 5: does the file still parse? None means yes.
def parser(name: str) -> ModuleType:
    """A parser library. Plain python3, without uv, may not have it: then the syntax is not checked."""
    try:
        return importlib.import_module(name)
    except ImportError as missing:
        raise LookupError(name) from missing


def sql_error(source: str) -> str | None:
    sqlglot = parser("sqlglot")
    errors = []
    for dialect in SQL_DIALECTS:
        try:
            sqlglot.parse(source, read=dialect)
            return None
        except sqlglot.errors.SqlglotError as error:
            errors.append(str(error).splitlines()[0])
    return errors[0]


# The Jinja only: dbt itself has to compile the SQL.
def jinja_error(source: str) -> str | None:
    jinja2 = parser("jinja2")
    try:
        list(jinja2.Environment().lex(source))
    except jinja2.TemplateSyntaxError as error:
        return str(error)
    return None


def yaml_error(source: str) -> str | None:
    yaml = parser("yaml")
    try:
        list(yaml.parse(source))
    except yaml.YAMLError as error:
        return str(error)
    return None


def toml_error(source: str) -> str | None:
    tomllib = parser("tomllib")
    try:
        tomllib.loads(source)
    except tomllib.TOMLDecodeError as error:
        return str(error)
    return None


def command_error(command: list[str]) -> str | None:
    result = subprocess.run(command, capture_output=True, text=True)
    return None if result.returncode == 0 else result.stderr.strip()


def syntax_error(file: Path, source: str) -> str | None:
    """The parser's message, or None. Raises LookupError when nothing here can parse the file."""
    try:
        if file.suffix == ".py":
            ast.parse(source)
        elif uses_jinja(file, source):
            return jinja_error(source)
        elif file.suffix == ".sql":
            return sql_error(source)
        elif file.suffix in {".yaml", ".yml"}:
            return yaml_error(source)
        elif file.suffix == ".toml":
            return toml_error(source)
        elif file.suffix in SHELL_SUFFIXES and shutil.which("bash"):
            return command_error(["bash", "-n", str(file)])
        elif file.suffix in NODE_SUFFIXES and shutil.which("node"):
            return command_error(["node", "--check", str(file)])
        else:
            raise LookupError(file.name)
    except SyntaxError as error:
        return str(error)
    return None


# Step 6: every check on one exercise
def check_entry(folder: Path) -> tuple[list[str], Path | None]:
    problems = [f"{path.name}: move its text into the top comment" for path in folder.iterdir() if path.name.lower() == "readme.md"]
    entry = lesson_entry(folder)
    if entry is None:
        named = read_lesson(folder).get("entry")
        problems.append(f".grade/lesson.json: entry is {named!r}, not a file inside this folder")
    return problems, entry


def check_comment(file: Path, source: str) -> list[str]:
    try:
        comment = top_comment(file, source)
    except Broken as broken:
        return [str(broken)]
    return heading_problems(comment) + stray_headings(comment, source) + text_problems(comment, source)


def main() -> int:
    if len(sys.argv) != 2 or not Path(sys.argv[1]).is_dir():
        print("usage: check_comment.py <exercise folder>")
        return 2
    folder = Path(sys.argv[1]).resolve()
    problems, entry = check_entry(folder)
    unparsed = False
    if entry:
        file = folder / entry
        source = file.read_text()
        problems += [f"{entry}: {problem}" for problem in check_comment(file, source)]
        try:
            error = syntax_error(file, source)
            problems += [f"{entry}: does not parse: {error}"] if error else []
        except LookupError:
            unparsed = True
    print(f"{'PROBLEMS' if problems else 'NOT CHECKED' if unparsed else 'CLEAN'}: the top comment of {entry or 'the entry file'}")
    print("".join(f"  {problem}\n" for problem in problems), end="")
    if unparsed:
        print(f"  NOT CHECKED {entry}: does it still parse? Run its command from type-checks.md")
    return 1 if problems else 2 if unparsed else 0


if __name__ == "__main__":
    sys.exit(main())
