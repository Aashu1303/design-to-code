# DES-53: Zed extension (Rust) with a tree-sitter grammar

Assignee: claude   Reviewer: codex
Branch: claude/DES-53   Worktree: ../design-to-code-claude-DES-53

## Goal
The human uses Zed. Give `.dac` files in Zed the same experience as VS Code (`packages/vscode`): syntax highlighting, outline, indentation, and the existing language server (`packages/lsp`, binary `dac-lsp --stdio`) for errors, hover, completion, go to definition, rename and formatting. Zed extensions are Rust compiled to WASM (`zed_extension_api`) plus a tree-sitter grammar.

Toolchain on this machine: rustc 1.92 with `wasm32-wasip1` and `wasm32-wasip2`; Zed at `/usr/local/bin/zed`; no tree-sitter CLI yet. GitHub repo: `Aashu1303/design-to-code`.

## Build
1. **Grammar** `packages/tree-sitter-dac/`: `grammar.js`, an external scanner in C for INDENT/DEDENT/NEWLINE (the language is indentation-based, 2 spaces; see `docs/spec.md` sections 2 and 10 EBNF), `queries/highlights.scm`, and a corpus under `test/corpus/`. Cover every construct in the spec, including `use`, `screen`, `component … native|extends`, `props`, `variant`, `state`, `profile`, screen variants (`screen A.b extends A`), properties, lists, ratios, sizes, strings, tokens, interactions (`on tap: go X as sheet`, `back`, `state …`), and decision 0007 parts: a `parts` block in native components and `on tap <part>: <action>` (DES-52 is adding these to the compiler in parallel; read `docs/decisions/0007-actions-on-native-component-parts.md`). Add `tree-sitter-cli` as a devDependency of this package (add it to `allowBuilds` in `pnpm-workspace.yaml` if its install script needs to run) and package scripts `generate` and `test`. Commit the generated `src/parser.c` (Zed builds the grammar from the repo).
2. **Zed extension** `packages/zed/`: `extension.toml` (id `dac`, grammar `dac` pointing at `https://github.com/Aashu1303/design-to-code` with `path = "packages/tree-sitter-dac"` and a `rev`), `Cargo.toml` (`crate-type = ["cdylib"]`, `zed_extension_api`), `src/lib.rs`, `languages/dac/config.toml` (`.dac` suffix, 2-space tabs, comment syntax if the spec has one), `highlights.scm`, `indents.scm`, `outline.scm` (screens, components, states, variants, profiles), `brackets.scm`.
3. **Language server launch** (`src/lib.rs`, `language_server_command`): use the user's `lsp.dac.binary` settings if set; else `worktree.which("dac-lsp")`; else `<worktree>/node_modules/.bin/dac-lsp` if present; else fail with a clear message that says how to install it. Always pass `--stdio`.
4. **README** `packages/zed/README.md`: install as a dev extension (Zed → Extensions → Install Dev Extension → `packages/zed`), how the grammar is fetched (the `rev` must be a pushed commit; for local work before a push, a `file://` repository URL), and how to point Zed at `dac-lsp`. Add one line to the root README "Editor" section.

## Allowed files
packages/tree-sitter-dac/**, packages/zed/**, pnpm-workspace.yaml (allowBuilds and the workspace list if needed), pnpm-lock.yaml, root README.md (Editor section only), .gitignore (Rust `target/`), eslint/prettier ignore files if generated C/JSON trips them, .agents/handoff/DES-53.md.

Do not touch packages/lsp, packages/compiler or examples (DES-52 is in there).

## Acceptance criteria
- [ ] `pnpm --filter tree-sitter-dac test` passes; every `.dac` file under `fixtures/listing` and `examples/rasoi` parses with no ERROR or MISSING node (add a script that checks this, list the count in the handoff); `fixtures/errors` files may error
- [ ] `cargo build --release --target wasm32-wasip2` in `packages/zed` succeeds; `cargo clippy` clean
- [ ] Queries are valid (`tree-sitter query` or `tree-sitter highlight` over a Rasoi screen shows sensible captures; paste a snippet in the handoff)
- [ ] Manual check notes: what the human should see after installing the dev extension
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit, write .agents/handoff/DES-53.md, report with `hc send t1 'DES-53 done: <one line>'`, and stop.
