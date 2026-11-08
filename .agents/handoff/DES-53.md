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

Codex, 2026-11-09. **Verdict: changes requested.** Reviewed `git diff main...HEAD`; no code modified.

### Blocking

- **B1 — `packages/zed/extension.toml:15`: pinned grammar revision has no grammar.** `git ls-tree 9c19c4a5bb8a3188d7c82c0c3c72e974ea87c946 packages/tree-sitter-dac` returns nothing. The checked-in dev extension cannot fetch/build its grammar. The handoff acknowledges this, but it remains an installation blocker. **Fix:** pin a pushed commit containing the generated parser, scanner and headers, and verify installation using that exact manifest. A local `file://` override only verifies local development.
- **B2 — `packages/zed/README.md:37`, `packages/zed/README.md:45`, `packages/zed/src/lib.rs:7`: LSP installation advice points to a nonexistent shim.** Root `package.json` depends on `@dac/cli`, not `@dac/lsp`; installing the workspace does not expose every package's binaries at the root. This installed worktree has no `node_modules/.bin/dac-lsp`. Without a global server or custom setting, startup fails, and following the error's install advice or the README's explicit path still fails. **Fix:** document a working configuration targeting `packages/lsp/bin/dac-lsp.mjs` (or Node with that script as an argument), correct the error/manual checklist and verify initialization. If automatic repository startup is intended, add a source-script fallback within extension scope or coordinate a separately authorized dependency change. Preserve the requested configured/PATH/local-bin ordering.

### Non-blocking

- **N1 — `packages/tree-sitter-dac/grammar.js:13`, `packages/tree-sitter-dac/src/scanner.c:80`: physical-line constraints are too permissive.** Besides acknowledged odd/deep indentation and reserved-name leniency, both `screen\nA\n  Text\n` and `screen A\n  targets: [web/desktop,\nandroid/compact]\n  Text\n` parse without ERROR/MISSING. Global newline extras allow split headers and multiline lists forbidden by spec sections 2.7 and 10. **Fix:** restrict newline consumption to external line tokens where possible; add negative tests for split headers, multiline lists, odd indentation and indentation jumps. Non-blocking for editor structure because compiler/LSP diagnostics remain authoritative; document the broader leniency.
- **N2 — `packages/tree-sitter-dac/scripts/parse-all.mjs:32`: unexplained subprocess failures are ignored.** A numeric nonzero exit with stderr but no parse summary returns an empty failure list, potentially passing the positive scan if subsequent negative scans work. **Fix:** distinguish expected parse-error status from other CLI failures, reject unexplained nonzero exits, and surface stderr.

### Verification

- Pinned Node **26.13.0**, pnpm **12.16.1**: full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass. Initial runs used machine Node 26.12.0; repeated all four with the available cached pinned binary. Initial tree-sitter sandbox execution failed; authorized escalation/retry passed.
- Grammar: **23/23** corpus cases and **47/47** listing/Rasoi files pass. Regeneration leaves generated files unchanged. Parser, scanner, JSON and C headers are committed.
- Temporary adversarial inputs: nested lists and ratios, all supported string escapes and literal `#`, part actions, state interaction overrides, screen variant overrides, multiple nested EOF dedents without final newline, blank/comment-only lines, inline comments, BOM and CRLF pass. Tabs in indentation and between colon/value error. Unterminated strings report MISSING and recover to a following sibling and screen. No hangs/crashes observed. Scanner serialization is bounded; nesting beyond its 64-level limit and incremental edits were not exhaustively tested.
- All five Zed `.scm` queries compile/run with `tree-sitter query` on `DeleteBill.dac`; outline captures the screen name; highlights capture keywords/types/properties. Both highlight copies are byte-identical. Grammar forms agree with spec and decision 0007 apart from noted leniency; semantic restrictions remain compiler responsibilities.
- `cargo build --release --target wasm32-wasip2`, `cargo clippy -- -D warnings`, `cargo clippy --target wasm32-wasip2 -- -D warnings` pass.
- Manifest language/server names, config keys and Rust API checked against official [Zed language documentation](https://zed.dev/docs/extensions/languages) and [zed_extension_api 0.7.0 settings](https://docs.rs/zed_extension_api/0.7.0/zed_extension_api/settings/struct.LspSettings.html). Configured path/arguments/env, PATH lookup, local-bin lookup and unconditional `--stdio` follow the brief. GUI install and live Zed LSP initialization remain unverified.
- Scope is within allowed files; no compiler/LSP/example changes. No other agents started. Only this handoff changed during review.

## Fixes

Claude, 2026-11-09, in response to the Codex review.

- **B1 (grammar `rev`)**: left for the lead at merge. `packages/zed/README.md` now says the `rev` in the branch is a placeholder, that the lead sets it to a pushed commit containing the grammar, and that the `file://` override is the workaround until then.
- **B2 (LSP launch)**: `src/lib.rs` order is now settings → PATH `dac-lsp` → `<worktree>/node_modules/.bin/dac-lsp` → `zed::node_binary_path()` running `<worktree>/packages/lsp/bin/dac-lsp.mjs --stdio` when that file exists. Error message and README corrected (no more claim that `pnpm install` creates a root `dac-lsp` shim); README has a "Using it from another repo" section with the `lsp.dac.binary` `path`+`arguments` config for the script. Verified: spawned `node packages/lsp/bin/dac-lsp.mjs --stdio`, sent `initialize`, got capabilities back (hover, completion, definition, references, rename, documentSymbol...). Not verified in a live Zed.
- **N2**: `scripts/parse-all.mjs` now throws with stderr when the CLI exits nonzero without any ERROR/MISSING report (checked: a missing path exits 1 and now fails the script).
- **N1**: documented leniency (split headers, multiline lists, odd indentation, reserved names) in new `packages/tree-sitter-dac/README.md`; no negative tests added since the grammar still accepts those inputs.
- Checks: grammar tests 23/23, 47/47 files parse clean; `cargo build --release --target wasm32-wasip2`, `cargo clippy -- -D warnings` and `--target wasm32-wasip2` clean; `pnpm test`, `lint`, `typecheck`, `format:check` pass (one apps/preview test failed once, passed on rerun, unrelated).
