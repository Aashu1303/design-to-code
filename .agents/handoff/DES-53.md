# DES-53 handoff: Zed extension + tree-sitter grammar

## What changed
- `packages/tree-sitter-dac/`: `grammar.js`, C external scanner (`src/scanner.c`: NEWLINE/INDENT/DEDENT, comment-only and blank lines skipped, synthetic NEWLINE at EOF), generated `src/parser.c` (committed), `queries/highlights.scm`, corpus in `test/corpus/` (23 cases: use, components incl. native/extends/slots/`parts`, screens, screen variants, states, profiles, values, interactions incl. `on tap <part>:`), `scripts/parse-all.mjs`. Scripts: `generate`, `test` (= generate, `tree-sitter test`, parse-all). `tree-sitter-cli` is a devDependency, allowed in `allowBuilds`.
- `packages/zed/`: `extension.toml` (id `dac`, grammar `dac` at `packages/tree-sitter-dac`), `Cargo.toml` (cdylib, `zed_extension_api` 0.7.0), `src/lib.rs`, `languages/dac/{config.toml,highlights.scm,indents.scm,outline.scm,brackets.scm}`, README.
- Language server launch order: `lsp.dac.binary` settings (path, arguments, env) → `worktree.which("dac-lsp")` → `<root>/node_modules/.bin/dac-lsp` → error explaining the three install options. `--stdio` always present (appended to user arguments if missing).
- Root: README Editor line, `.gitignore` (`target/`, zed `grammars/`, `extension.wasm`), `.prettierignore` (generated `src/` of the grammar), `eslint.config.js` (ignore `grammar.js`, which is CommonJS tree-sitter DSL), `pnpm-workspace.yaml` (`tree-sitter-cli: true`), lockfile.

## Verification
- `pnpm --filter tree-sitter-dac test`: 23/23 corpus cases pass; **47** `.dac` files (`fixtures/listing` + `examples/rasoi`) parse with no ERROR or MISSING node; two deliberately malformed files (tab indentation, unterminated string) are confirmed to error.
- `cargo build --release --target wasm32-wasip2` OK; `cargo clippy -- -D warnings` clean (host and wasip2).
- Queries validated with `tree-sitter query` on `examples/rasoi/screens/*.dac` (all five `.scm` files). Highlight sample (`DeleteBill.dac`):
  ```
  use          keyword            rasoi-ds   namespace
  @            punctuation.delimiter    1.0   number
  screen       keyword            DeleteBill type
  targets      property           [          punctuation.bracket
  ```
- Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass.

## Decisions / things to know
- **Lead action: `rev` in `packages/zed/extension.toml` is the current HEAD of the branch base (`9c19c4a`), which does not contain the grammar.** After merge and push, set it to the pushed commit that contains `packages/tree-sitter-dac/src/parser.c`. Until then use a `file://` repository in the dev extension (README).
- `highlights.scm` exists twice (grammar package and `languages/dac/`), documented in the Zed README. A symlink was avoided because Zed copies the extension folder.
- Grammar is lenient where the compiler is strict: `on`/`state`-like reserved words are accepted as names in prop declaration position, odd indentation (3 spaces) and over-deep indentation do not produce ERROR. The compiler/LSP stay the authority; the grammar is for highlighting and structure.
- Decision 0007 syntax implemented as in the RFC: `parts` block after props and variants (`part_declaration` lines), `on <trigger> [<part>]: <action>` (`interaction` has a `part` field). Rules (undeclared part etc.) are compiler business. If DES-52 changes the spelling, edit `grammar.js` and regenerate.
- tree-sitter `:error` corpus tests were awkward in 0.25, so negative cases live in `parse-all.mjs`.

## Manual check for the human (not done: no GUI access)
Zed → Extensions → Install Dev Extension → `packages/zed`. Open `examples/rasoi/screens/Bills.dac`: keywords/types/properties/strings coloured, `#` comments dimmed, outline shows `Bills`, 2-space indent after Enter, no tab insertion. With `pnpm install` run in the repo, `dac-lsp` should start (diagnostics, hover, completion). Check Zed's log (`zed: open log`) if the language server fails: the message names the three ways to provide the binary. Also confirm the grammar compiles inside Zed (it downloads wasi-sdk on first use) — I only verified it with the tree-sitter CLI.

## Review
(codex)
