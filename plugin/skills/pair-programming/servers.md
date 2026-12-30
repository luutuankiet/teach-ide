# Language servers

The on note already names the servers this repository needs. The defaults:

| language | server | per-user install | start line |
|---|---|---|---|
| TypeScript, JavaScript | tsgo (TypeScript 7) | `npm i -g @typescript/native-preview` | `tsgo --lsp --stdio` |
| Python | ty | `uv tool install ty` | `ty server` |
| YAML | yaml-language-server | `npm i -g yaml-language-server` | `yaml-language-server --stdio` |
| JSON | vscode-json-language-server | `npm i -g vscode-langservers-extracted` | `vscode-json-language-server --stdio` |
| Dockerfile | docker-langserver | `npm i -g dockerfile-language-server-nodejs` | `docker-langserver --stdio` |
| Shell | bash-language-server | `npm i -g bash-language-server` | `bash-language-server start` |
| Go | gopls | `go install golang.org/x/tools/gopls@latest` | `gopls` |
| Rust | rust-analyzer | `rustup component add rust-analyzer` | `rust-analyzer` |
| Svelte | svelte-language-server | `npm i -g svelte-language-server` | `svelteserver --stdio` |
| HTML | vscode-html-language-server | `npm i -g vscode-langservers-extracted` | `vscode-html-language-server --stdio` |
| CSS, SCSS, Less | vscode-css-language-server | `npm i -g vscode-langservers-extracted` | `vscode-css-language-server --stdio` |
| PHP | intelephense | `npm i -g intelephense` | `intelephense --stdio` |
| Lua | lua-language-server | release download into `~/.local`, if you can | `lua-language-server` |
| C, C++ | clangd | release download into `~/.local`, if you can | `clangd` |
| Java | jdtls | none: start it only if present, else skip | `jdtls -data <folder>` |
| TOML | taplo | release download into `~/.local/bin`, or `cargo install taplo-cli --locked` | `taplo lsp stdio` |
| Terraform | terraform-ls | release download into `~/.local/bin`, if you can | `terraform-ls serve` |
| Perl | Perl Navigator | `npm i -g perlnavigator-server` (needs `perl`) | `perlnavigator --stdio` |

Several servers run at once, each told only about its own files (by
extension, or by name for `Dockerfile` and `go.mod`). Running the same
server's line again replaces it. Any other server works too, given the
command that runs it over stdio; add `--ext py,pyi` (its file extensions)
right after `lsp`, or every changed file is sent to it. If the user names a
different server for a language ("I use pyright"), use theirs instead.
`: teach-ide pair-programming lsp off` stops them all.

From then on, every file anyone changes (the user, a subagent, you) is sent to
the servers, and you and each subagent get notes like this:

```
pair-programming: type errors from `ty server`, + new, - fixed (1 error open in checked files):
+ app.py:2:10 error Object of type `Literal[1]` is not assignable to `str` [invalid-assignment]
- lib.py:7:1 error Name `foo` used when not defined [unresolved-reference]
```

With more than one server the header drops the command and each line ends
with the server's name in brackets. These are what the user sees in their
editor. The servers check in the background, so an edit's errors usually
arrive one note after its diff. An error that only moves to another line is
not reported again. At most 20 lines per note.
