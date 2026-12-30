# Naming shapes and checking them, per language

The rules are in `build.md` under "Shapes". This page says how each language
does them. Run every command from the exercise folder.

| language | name a shape with | catch-all types to replace | handover check |
|---|---|---|---|
| Python | `TypedDict` for real dicts (JSON lines, rows), `dataclass` for objects the harness creates, `pydantic` only where the code validates | bare `dict` or `list`, `Any` | `check_types.py` |
| TypeScript | `type` or `interface` | `any`, `object`, `Function` | `check_types.py` |
| JavaScript | JSDoc `@typedef` with one `@property` per key | `{any}`, `{Object}`, `{Array}`, `{*}` | `check_types.py` |
| Go | `struct` with `json` tags | `any`, `interface{}`, `map[string]any` | `go vet ./...` (needs `go.mod`) |
| Rust | `struct`, with serde derives for JSON | `serde_json::Value`, `dyn Any` | `cargo check --all-targets` (needs `Cargo.toml`) |
| Java | `record` | `Object`, raw `Map` or `List` | `javac -Xlint:all -d /tmp/out $(find . -name '*.java')` |
| SQL | no named types: a sample-data table or CTE with every column cast, and a comment per step listing its output columns and types | untyped literals, `select *` between steps | run it: `duckdb -bail < ex.sql` |
| dbt | the same, plus `data_type` per column and an enforced contract in the model's YAML | the same | `dbt build --select <model>` |
| any other | its own idiom for a record | its "anything" type | the checker or compiler behind its language server in the IDE. No type checker: a shape comment beside the data, plus a syntax check or linter |

`check_types.py` also searches Go, Rust and Java for catch-all types, but
prints `NOT CHECKED` and exits 2 for their compile step, and for every
language it does not know. Then the command above is the check, and you
search for catch-all types yourself.

## TypeScript and JavaScript: tsconfig.json

Put this in the exercise folder, so the editor and the check read the same
settings. JavaScript files are checked too. Keep `await` inside an `async
function main()`: at the top level it is an error without a `package.json`.

```json
{
  "compilerOptions": {
    "strict": true, "noEmit": true, "allowJs": true, "checkJs": true,
    "module": "nodenext", "allowImportingTsExtensions": true, "types": []
  },
  "include": ["**/*"]
}
```

## When the real code wants a third-party class

In the snapshot, put the fake's own type in the signature, mark it
`Replaced:`, and drop the import. Nothing to install and nothing to convert.

A fake that sends a bad answer on purpose names that shape too
(`-> DefsAnswer | ErrorAnswer`), with a `cast` where the real code trusts the
answer.

If the real class must stay, because the lesson uses it or the edit zone names
it, convert the fake once, where it is handed over, and say so:

```python
# Injected: the code wants an httpx.Client; this fake has only the method it calls.
client = cast(httpx.Client, FakeClient())
```

Use `cast` rather than a subclass of the real class: ty rejects a subclass
whose method is simpler than the original, and the methods you did not
replace stay real. TypeScript does the same with
`fake as unknown as RealClient`. When the code wants a `NewType`, call it on
the value (`BlobUri("gs://...")`).

## Real code that has errors of its own

Work down this list, and mark each edit `Replaced:`:

1. Cut the line, if the exercise does not need it.
2. A missing import: copy the piece it needs into the snapshot, or add the
   package to the `# /// script` header.
3. A loose or wrong type: correct the annotation.
4. The error cannot go without changing what the code does: silence that one
   line and say why (`# ty: ignore[<rule>]`, `// @ts-expect-error <why>`).

## The calls section, per language

The rules are in `build.md` under "The calls". The two marker lines keep their
words in every language, behind that language's comment sign.

Python, TypeScript and JavaScript calls are live. Go, Rust and Java stop
building on a type error, so there the section stays commented out: calls once,
notes twice. TypeScript and Python do the same when the exercise's own run or
`check.py` runs a type checker over the file.

| language | wrapper nothing calls | note, then call | what checks it |
|---|---|---|---|
| Python | `def try_calls() -> None:` with a docstring | `# typo`, `handle(...)` | `check_types.py` |
| TypeScript, JavaScript | `function tryCalls(): void {` (no return type in JavaScript) | `// typo`, `handle(...)` | `check_types.py` |
| Go | `func tryCalls() {` | `// // typo`, `// handle(...)` | by hand |
| Rust | `#[allow(dead_code)] fn try_calls() {` | `// // typo`, `// handle(...);` | by hand |
| Java | `static void tryCalls() {` | `// // typo`, `// handle(...);` | by hand |
| SQL, dbt | leave the section out: no type checker | | |

By hand: copy the exercise to a throwaway folder, remove one comment level
inside the section, run the language's command from the first table, and
compare the errors with the cases. In Go, assign an unused result to `_` and
use only packages the file already imports.
