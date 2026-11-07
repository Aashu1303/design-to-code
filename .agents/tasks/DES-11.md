# DES-11: Indentation-aware lexer

Linear: https://linear.app/design-to-code/issue/DES-11
Assignee: codex   Reviewer: claude
Branch: codex/DES-11   Worktree: ../design-to-code-codex-DES-11

## Goal
Turn `.dac` source text into tokens, with NEWLINE/INDENT/DEDENT from a 2-space indent stack, exactly as spec v0.2 section 2 defines. This is the base the parser (DES-13), formatter (DES-15) and language server (DES-42) build on.

## Read first
- AGENTS.md
- docs/spec.md v0.2 (frozen): section 2 (all), section 10 grammar and its notes
- docs/errors.md: diagnostic format, DAC001, DAC002, DAC015
- docs/decisions/0003-syntax.md, 0004-stack.md

The Linear ticket predates v0.2: ignore its `->` token. The spec wins over the ticket.

## Allowed files
- packages/compiler/src/lexer/** (new)
- packages/compiler/src/diagnostics.ts (new): the shared `Diagnostic` and `SourceRange` types
- packages/compiler/src/index.ts (export the lexer API)
- docs/errors.md (only to add new lexer codes from DAC034 up, same shape as existing entries)
- .agents/handoff/DES-11.md (new)

## Acceptance criteria
- [ ] `lex(source: string, file: string)` returns `{ tokens, diagnostics }` and never throws on any input
- [ ] Token kinds per spec 2.4-2.6: UPPER, LOWER, PROFILE_NAME, STRING, NUMBER, RATIO, SIZE, VERSION (only after `@`), reserved keywords as their own kinds, `: . = @ [ ] , < >`, NEWLINE, INDENT, DEDENT, EOF
- [ ] Contextual keywords (`tap`, `longpress`, `sheet`, `modal`, `back`) are lexed as LOWER; the parser decides
- [ ] Comments are kept as COMMENT tokens (or attached trivia) with their range, so the formatter can restore them; blank and comment-only lines do not affect indentation
- [ ] Every token has a range: file, start and end line/column (1-based, Unicode code points per errors.md) and start/end offsets
- [ ] Indentation rules of 2.2: odd count, jump of more than one level, dedent to a non-enclosing level -> DAC001; tab outside string/comment -> DAC002; comma outside `[ ]` -> DAC015. Message, hint and range match the catalog entries
- [ ] Error recovery: after a diagnostic the lexer keeps going and reports later problems in the same file
- [ ] BOM ignored, CRLF normalised, missing final newline handled (synthetic NEWLINE then DEDENTs), trailing spaces ignored
- [ ] Strings: only `\"` `\\` `\n` escapes; unterminated string, bad escape, unexpected character, malformed number/ratio/size each get a new catalog code (DAC034+), added to docs/errors.md with a verified code frame
- [ ] All files in `fixtures/listing/` lex with zero diagnostics
- [ ] Unit tests (`*.test.ts` next to the code) for every token kind and every diagnostic code the lexer emits; `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## Out of scope
- Parsing, AST, validation, the IR.
- Changing the spec. If a lexical rule is unclear, pick the reading closest to the spec text, and list it under "Open questions" in the handoff.

## When done
Commit on your branch, write .agents/handoff/DES-11.md, report with `hc send`, and stop.
