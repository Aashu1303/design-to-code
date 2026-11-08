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

Zed builds the grammar from a git repository, not from this folder. `extension.toml` points at `https://github.com/Aashu1303/design-to-code`, `path = "packages/tree-sitter-dac"`, at a fixed `rev`. That `rev` must be a **pushed** commit that contains `packages/tree-sitter-dac/src/parser.c`. The `rev` in the branch is a placeholder: the lead sets it to the real merge commit (a pushed one with the grammar) when merging to `main`, and the dev extension won't load its grammar until then; until that happens use the `file://` override below. After changing the grammar, regenerate it (`pnpm --filter tree-sitter-dac generate`), commit, push, and update `rev` to that commit.

For local work before a push, point the grammar at your clone:

```toml
[grammars.dac]
repository = "file:///absolute/path/to/design-to-code"
rev = "<any commit that contains the grammar>"
path = "packages/tree-sitter-dac"
```

The commit must exist locally; the `file://` URL is for development only, don't commit it.

## Language server

The extension runs the language server with `--stdio`, choosing how to start it in this order:

1. `lsp.dac.binary` in your Zed settings (`path`, optional `arguments`, `env`).
2. `dac-lsp` on the PATH Zed sees for the project.
3. `<project>/node_modules/.bin/dac-lsp`.
4. Fallback, only when the opened project is this repo: Zed's bundled Node running `<project>/packages/lsp/bin/dac-lsp.mjs --stdio`. Needs `pnpm install` first (the script loads TypeScript sources through `tsx`).

`pnpm install` in this repo does **not** put `dac-lsp` in the root `node_modules/.bin`, so step 4 is what makes opening this repo work. If none applies, the server fails to start with a message listing these options.

### Using it from another repo

Point the settings at the script in your clone of this repo (use your Node path; `which node`):

```json
{
  "lsp": {
    "dac": {
      "binary": {
        "path": "/usr/local/bin/node",
        "arguments": ["/path/to/design-to-code/packages/lsp/bin/dac-lsp.mjs"]
      }
    }
  }
}
```

`--stdio` is appended automatically. Or put a `dac-lsp` wrapper on your PATH that runs `node /path/to/design-to-code/packages/lsp/bin/dac-lsp.mjs "$@"`.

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
