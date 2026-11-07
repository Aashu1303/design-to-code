# Handoff: DES-11

Agent: codex   Branch: codex/DES-11   Commit: see `git log -1` (implementation and handoff committed together).

## What changed

- Added `lex(source, file)` and exported the API; retained the scaffold placeholder export.
- Added shared `SourcePosition`, `SourceRange` and `Diagnostic` types.
- Implemented spec v0.2 lexical kinds, reserved words, contextual LOWER words, indentation markers, original-source ranges, decoded strings and preserved COMMENT tokens.
- Added DAC001/DAC002/DAC015 diagnostics and catalog entries DAC034–DAC037 (unterminated string, unsupported escape, unexpected character, malformed numeric literal including versions).
- Added seven failing `.dac` fixtures and 35 lexer tests: every token/diagnostic, exact catalog wording/hints/frames, all 17 listing fixtures and 500 deterministic arbitrary UTF-16 samples. Compiler total: 36 tests including scaffold.

## Decisions I made (and why)

- Ranges have exclusive ends. Offsets index UTF-16 in original source; line/column count Unicode code points. Leading BOM adds an offset but no column. CRLF is one normalized NEWLINE with its original two-code-unit range.
- Token `text` preserves spelling except NEWLINE normalizes to LF. `value` decodes strings, normalizes NEWLINE, and is empty for INDENT/DEDENT/EOF; otherwise it preserves spelling.
- Blank/comment-only lines produce no NEWLINE or indentation changes. Parser consumers must filter COMMENT tokens. Tabs before a comment still diagnose, since they are outside the comment.
- A missing significant-line newline is synthesized at EOF with a zero-width range, followed by DEDENTs and EOF. Blank/comment-only lines update EOF position without adding parser line tokens.
- After invalid indentation, retain the actual observed indent as a recovery level, so later lines still get their own diagnostics. Block/body validation remains parser work.
- Bracket depth resets each physical line because lists cannot span lines. Unmatched brackets remain parser work.
- Malformed contiguous numeric-looking runs receive one diagnostic and are skipped, rather than split into plausible smaller literals. VERSION requires direct adjacency to `@`; `@ 3.2` yields `@` and NUMBER for parser rejection.
- Tests use Vite raw globs for fixture/catalog text, avoiding dependency/config changes outside scope just to add Node test types.

## Open questions

- Spec does not prescribe malformed-number or indentation recovery tokens; the choices above are local implementation choices for parser review.
- Lead must reconcile these shared ranges with DES-12's IR location schema, as planned in `docs/handoff.md`.
- Installed Node is 26.12.0; `.nvmrc` requests unavailable 26.13.0. Validation used 26.12.0 and pinned pnpm 12.16.1. This pre-existing environment mismatch remains.

## How to verify

All passed:

- `pnpm test`: 41 tests across six packages, including 36 compiler tests.
- `pnpm lint`
- `pnpm typecheck`
- `pnpm format:check`
- `git diff --check`

Dependency installation needed an approved network retry; manifests/lockfile are unchanged. Writing this handoff and committing needed escalation because `.agents` and worktree git metadata are read-only in the sandbox. All edits stay within the brief. No agents started. Decisions, shared handoff and Linear remain untouched (lead owns those).

## Review

Pending Claude cross-review by the lead. Worker stops after commit and report to `t1`.
