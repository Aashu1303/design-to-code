# DES-15: Formatter, `dac fmt`

Linear: https://linear.app/design-to-code/issue/DES-15
Assignee: claude   Reviewer: codex
Branch: claude/DES-15   Worktree: ../design-to-code-claude-DES-15

## Goal
One canonical layout for every `.dac` file, so diffs stay clean and AI output looks like human output. Build `format()` on the parser's AST and wire the first CLI command, `dac fmt`.

## Read first
- AGENTS.md
- docs/spec.md v0.2: sections 2-7, 10, and 4 ("the formatter sorts them: `id` first, then `on …` interactions last, otherwise definition order in the DS")
- packages/compiler/src/parser/ (ast.ts, index.ts; comments are a positioned side list) and .agents/handoff/DES-13.md
- packages/compiler/src/lexer/ (token spelling, strings and escapes)
- fixtures/listing/

## Allowed files
- packages/compiler/src/format/** (new): formatter + tests
- packages/cli/** (replace the placeholder): `dac` bin with `fmt` (writes files) and `fmt --check` (exit 1 and list unformatted files). Use `node:util` parseArgs, no new dependencies. Leave room for `dac check` (DES-16)
- fixtures/format/** (new): before/after cases
- .agents/handoff/DES-15.md (new)

Do not edit packages/compiler/src/index.ts (lead wires exports; import from `@dac/compiler` paths the lead will add, or from `../../compiler/src/format/index.js` via the workspace dependency `@dac/compiler` with a subpath; pick one and note it), src/parser/**, src/lexer/**, src/lower/**, src/ir/** (DES-14 runs in parallel). If the parser blocks you (missing info in the AST), stop and report rather than editing it.

## Acceptance criteria
- [ ] `format(source, file)` returns formatted text, or the source unchanged plus diagnostics when the file has parse errors (never format a broken file)
- [ ] Normalises indentation (2 spaces), spacing around `:`, list spacing, string quoting/escapes, one blank line between top-level declarations, trailing newline, no trailing spaces
- [ ] Property order: `id` first, `on …` last, others in source order (DS definition order needs DS info: leave a hook taking an optional per-component order, used later)
- [ ] Every comment preserved in place (whole-line and trailing)
- [ ] Idempotent: fmt(fmt(x)) == fmt(x) for every fixture and format case
- [ ] Round-trip: parse(fmt(x)) equals parse(x) for every fixture, ignoring ranges
- [ ] `dac fmt <paths|globs>` writes; `dac fmt --check` exits non-zero listing files; tests for both (temp dirs)
- [ ] All fixtures/listing files are already canonical, or fixed in a note (do not edit fixtures/listing; list diffs in the handoff for the lead)
- [ ] `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## Out of scope
- DS-aware property ordering, LSP formatting provider (DES-42), syntax migrations.

## When done
Commit on your branch, write .agents/handoff/DES-15.md, report with `hc send`, and stop.
