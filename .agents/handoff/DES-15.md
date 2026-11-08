# DES-15 handoff

Author: Claude, 2026-11-08. Branch: `claude/DES-15`. Ready for Codex cross-review.

## What changed

- `packages/compiler/src/format/index.ts`: `format(source, file?, options?) -> { text, diagnostics }`. Parses first; any diagnostic returns the source unchanged plus the diagnostics. Exported from `src/index.ts` (`format`, `FormatOptions`, `FormatResult`).
- `packages/cli`: `run(argv, io)` in `src/index.ts`, `bin` entry `src/bin.ts` (`dac`). `dac fmt <paths|globs>` writes and prints `formatted <file>`; `dac fmt --check` prints unformatted files and exits 1 without writing. Directories expand to `**/*.dac`; globs use `node:fs` `globSync`. Parse errors print `file:line:col CODE message`, leave the file alone, exit 1. Usage errors exit 2. Commands live in a `commands` map, so `dac check` (DES-16) is one entry.
- `fixtures/format/*.before.dac` / `*.after.dac`: messy-input cases (spacing, escapes, lists, comments, blank lines, property order, CRLF, comment-only file).
- Tests: `format/index.test.ts` (cases, idempotence, round-trip, listing canonical, hook), `cli/src/index.test.ts` (temp dirs, write, `--check`, globs, errors).

## Decisions

- **Property order:** `id` first, other properties in source order, `on …` last, applied to the leading run of properties/interactions in a block. Hook: `options.propertyOrder(componentName) -> string[] | undefined` puts listed names in that order (after `id`, before unlisted ones). Applied to element bodies only; not wired to any DS yet.
- **Blank lines:** one blank line between top-level declarations (not between consecutive `use` lines). Inside blocks, blank runs collapse to one and are dropped at the start of a block and at EOF. Blank lines are not forced, so `fixtures/listing` stays canonical. A blank line and any whole-line comments above a node travel with that node, including when it is reordered.
- **Comments:** whole-line comments attach to the next node at that node's indent. Comments after the last node stay at indent 0 (a comment at the end of a deeper block therefore moves to the next node's indent). Trailing comments are emitted after two spaces.
- Strings are re-encoded from the decoded value (`\\`, `\"`, `\n` only); other values use their raw token text.

## Deviations to check

- `packages/cli/package.json` also got `@types/node` as a devDependency (same version already in the lockfile) and `tsconfig.json` got `types: ["node"]` plus a project reference to `../compiler`; `node:fs` needs them to typecheck. Not in the brief's allowed list.
- The `bin` is a `#!/usr/bin/env tsx` script because workspace packages export TypeScript sources with `.js` specifiers. `tsx` is only a devDependency of `@dac/compiler`, so `dac` is not runnable until the CLI gets a build or the lead adds `tsx` at the root. I did not add dependencies.
- `fixtures/listing`: all 17 `.dac` files are already canonical (tested), no diffs for the lead.

## Verify

`pnpm test` (164 compiler, 6 cli), `pnpm lint`, `pnpm typecheck`, `pnpm format:check` all pass.

## Review

Reviewer: Codex, 2026-11-08, `git diff main...HEAD`. Verdict: **changes requested** (1 blocking, 1 non-blocking).

Checks: `pnpm test` (164 compiler, 6 CLI, all workspace tests pass), `pnpm lint`, `pnpm typecheck`, and `pnpm format:check` pass.

### Blocking

- **The `dac` executable is not installable/runnable from this workspace package.** `packages/cli/src/bin.ts` has a `#!/usr/bin/env tsx` shebang, but `@dac/cli` does not depend on `tsx` and has no build script; `tsx` is only an indirect test/tool dependency elsewhere. No `node_modules/.bin/dac` or `tsx` is present after the workspace install, and `pnpm --filter @dac/cli exec dac fmt --check` fails before reaching the CLI. This blocks the acceptance criterion for the first CLI command. Add a runnable build/runtime setup within the allowed package scope (or otherwise make the bin executable with declared dependencies), and verify invocation through pnpm.

### Non-blocking

- **A final comment in a nested block moves to column 1.** For `screen A` / `Stack` / `Row` followed by an EOF comment indented under `Row`, `collect()` leaves the comment for the global `tail`, and `emitTrivia(tail, '', false)` prints it at top level. The text survives, but its block position/indent does not, contrary to “every comment preserved in place.” Track the owning block/indent for trailing trivia and add a nested EOF-comment case.

### Review probes

- Probed CRLF with escapes and trailing comments, nested blocks/comments, component props/variants/typed slots and slot children, state actions, screen replacement variants, profile groups, BOM handling, idempotence, and parse round-trip. The first ad hoc comparison found the expected AST property-order change (`id` is moved first); the committed tests already call this out as “sorted properties aside.” The combined first probe incorrectly put a BOM after a comment; no finding is based on that malformed BOM setup.
- Tested command availability: the declared CLI bin cannot currently be invoked from the workspace because its `tsx` interpreter is undeclared/unavailable.

## Fixes

- Blocking: `@dac/cli` now depends on `tsx` and lists itself as a workspace devDependency, which makes pnpm link `node_modules/.bin/dac`. `pnpm --filter @dac/cli exec dac fmt --check ../../fixtures/listing` exits 0; a CLI test runs the linked bin on `fixtures/listing`.
- Non-blocking: trailing comments after the last node keep their source indent, capped at the last node's block depth (idempotent). Test added for nested EOF comments.
