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

### Claude cross-review (2026-11-08)

Verified: `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` all pass on `ece00cc`. Probed edge cases with a scratch script outside the repo (BOM-only, empty, CRLF, CR at EOF, lone CR, astral chars, tabs, odd/jump/dedent mixes, comment-only lines before dedent, malformed numerics, long lines). Token kinds, keyword/contextual handling, VERSION adjacency, synthetic NEWLINE + DEDENT at EOF, CRLF ranges and code-point columns all behave per spec §2. DAC034–DAC037 catalog entries have the right shape and their frames match what the lexer emits.

1. **Blocking: a single over-indented line causes a follow-on DAC001 on the next, correctly indented line.** Recovery pushes the observed level, so the next correct line looks like a dedent to a non-enclosing level. `screen A\n    Stack\n  Text\n` reports DAC001 at 2:1 (right) and DAC001 at 3:1, "dedent to an enclosing indentation level. | Use 0 leading spaces on this line." That second one is wrong, and it breaks errors.md ("avoid follow-on errors caused by that failure"). The same thing happens after an odd line: `screen A\n   Stack\n     Text\n  Row\n` flags `Row` at 2 spaces. Fix: mark stack levels that come from an erroneous line. When a later dedent lands strictly between such a level and its parent, replace that level silently instead of reporting. Add a test that asserts exactly one diagnostic for both inputs. A side effect of the current path: the DEDENT is emitted at the first-token offset *before* an INDENT that starts at column 1, so token offsets are not monotonic on that line.
2. **Non-blocking (fix before DES-42): `lex` is quadratic in line length.** `position()` runs `Array.from(source.slice(lineStart, at))` for every token, and every identifier/number regex runs on `source.slice(cursor, end)`. Measured: a 10k-char line takes 143 ms, a 40k-char line takes 2.4 s (100k short lines take 54 ms). A pasted long line would freeze the language server. Fix: track the column incrementally and use sticky (`/y`) regexes with `lastIndex`.
3. **Non-blocking: the DAC001 jump and dedent messages don't name the required level.** errors.md's scope notes ask the message to describe the actual indentation and the required enclosing level; today that level only appears in the hint. The odd-count hint is always "Remove one leading space", which is wrong when the line is also too deep (`A\n       B` → 6 spaces is still invalid). Tests for jump/dedent check only the codes, not message, hint or range.
4. **Non-blocking: catalog placement.** DAC034–DAC037 were appended after "Scope notes for fixture authors", so they sit outside `## Catalog` and after DAC100. Move them after DAC033. The intro line "All DAC001–DAC033 diagnostics below have severity `error`" should now say DAC037.
5. **Non-blocking: noisy recovery for runs.** `Text ééé` gives three DAC036. `"abc\` gives DAC035 and DAC034 for one problem. Suggest one DAC036 per contiguous run of disallowed characters, and skipping DAC035 when the backslash is the last character before an unterminated end.
6. **Non-blocking: DAC036 message uses `JSON.stringify`.** A stray backslash renders as `The character "\\"`, and control characters render as `"\r"`, `"\u0000"`. Show the literal character for printable ones and `U+XXXX` for control or invisible ones (NBSP, zero-width space). The frame also prints a raw lone `\r`, which garbles terminal output.
7. **Non-blocking: DAC015 hint includes trailing comments and spells numbers inconsistently.** `gap: md, padding: sm # note` → "move padding: sm # note to a new line with 6 leading spaces". Strip the comment from `following`, and either always use digits or always use words ("four" is used only for 4).
8. **Non-blocking: lexical edge cases the parser will inherit.** `Photo-1` lexes as `UPPER NUMBER(-1)` with no diagnostic, though spec §2.4 says UPPER never contains hyphens. A DAC036 on `-` directly after an UPPER would give a better message. `none/x` and `true/x` lex as PROFILE_NAME although LOWER excludes reserved words. Either reject them here or note that the parser/validator owns this.
9. **Non-blocking: a tab in the indentation skips indent bookkeeping entirely.** `\tText` under a 2-space block emits no INDENT/DEDENT, so the parser sees it as a sibling at the previous level. That's acceptable recovery, but document it. Treating a leading tab as 2 spaces for the stack would give the parser a closer tree.
10. **Non-blocking, API: the frame is built inside the lexer.** `Diagnostic.frame` is pre-rendered from the line text, so every later phase (resolver, validator) has to carry source lines to build frames, and the LSP never needs them. Suggest a shared `renderFrame(source, range)` in `diagnostics.ts`, with `Diagnostic` keeping only structured fields. `code` could also be a `DiagnosticCode` union. The rest of the API works for parser, formatter and LSP: UTF-16 offsets (which LSP uses natively) plus code-point columns, COMMENT tokens with ranges, and line gaps recoverable from ranges for blank-line preservation. Since spec §10 says comments never reach the parser, export a small `significantTokens(tokens)` (or a separate `comments` array) so the parser and formatter don't each re-implement the filter.

Verdict: merge after item 1. Items 2–10 can be follow-ups; item 2 should land before DES-42.
