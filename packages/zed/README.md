# Design-as-Code for Zed

Syntax highlighting, outline, indentation and the `dac-lsp` language server (errors as you type, hover, completion, go to definition, rename, formatting) for `.dac` files in [Zed](https://zed.dev). It matches the VS Code extension in `packages/vscode`.

- `extension.toml`, `Cargo.toml`, `src/lib.rs`: the extension (Rust, compiled to WASM by Zed). It only starts the language server.
- `languages/dac/`: language config and queries. `highlights.scm` is a copy of `packages/tree-sitter-dac/queries/highlights.scm`; keep them equal.
- The grammar lives in `packages/tree-sitter-dac` (tree-sitter, hand-written external scanner for indentation).

## Install as a dev extension

Needs Rust installed with `rustup` (Zed compiles the extension itself).

1. Zed → Extensions (`cmd-shift-x`) → **Install Dev Extension** → choose this folder, `packages/zed`.
2. Open a `.dac` file. The language is "Design-as-Code".

### How the grammar is fetched

Zed builds the grammar from a git repository, not from this folder. `extension.toml` points at `https://github.com/Aashu1303/design-to-code`, `path = "packages/tree-sitter-dac"`, at a fixed `rev`. That `rev` must be a **pushed** commit that contains `packages/tree-sitter-dac/src/parser.c`. After changing the grammar, regenerate it (`pnpm --filter tree-sitter-dac generate`), commit, push, and update `rev` to that commit.

For local work before a push, point the grammar at your clone:

```toml
[grammars.dac]
repository = "file:///absolute/path/to/design-to-code"
rev = "<any commit that contains the grammar>"
path = "packages/tree-sitter-dac"
```

The commit must exist locally; the `file://` URL is for development only, don't commit it.

## Language server

The extension runs `dac-lsp --stdio`, choosing the binary in this order:

1. `lsp.dac.binary` in your Zed settings (`path`, optional `arguments`, `env`).
2. `dac-lsp` on the PATH Zed sees for the project.
3. `<project>/node_modules/.bin/dac-lsp` (present after `pnpm install` in this repo).

If none exists the language server fails to start with a message saying how to install it. `--stdio` is always passed.

```json
{
  "lsp": {
    "dac": {
      "binary": { "path": "/path/to/design-to-code/node_modules/.bin/dac-lsp" }
    }
  }
}
```

## What you should see

- Keywords (`screen`, `component`, `props`, `on`, `go`, ...) highlighted, component names as types, property names, strings, numbers and `#` comments in their own colours.
- The outline (`cmd-shift-o`, outline panel) lists components, screens, screen variants, profiles, variants and states.
- Pressing enter after a block header indents two spaces; tabs are never inserted.
- Errors from `dac check` appear as you type; hover, completion, go to definition, rename and format document work through the language server.

## Develop

```sh
pnpm --filter tree-sitter-dac test       # corpus + every example/fixture parses
cd packages/zed
cargo build --release --target wasm32-wasip2
cargo clippy --target wasm32-wasip2 -- -D warnings
```
