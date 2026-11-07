# DES-13 handoff

Author: Codex, 2026-11-08. Branch: `codex/DES-13`. Ready for Claude cross-review.

## What changed

- Added `packages/compiler/src/parser/ast.ts` and `parser/index.ts`. API: `parse(source, file = '<input>') -> { ast, diagnostics }`; import directly from the parser directory until the lead wires the compiler export.
- AST retains declarations, uses, ordered bodies, props/types/defaults, variants, native headers, inheritance, targets, elements, slot markers, profile groups, overrides, interactions, actions and all value forms. Lower names remain unresolved.
- Every node/value/type/action has a source range. Names, variants, bases, prop names, id values, action targets, profiles, DS name/version and events retain exact ranges. Literal values retain raw text and lexer-decoded strings. Ranges count UTF-16; diagnostic display columns count code points.
- Comments are a positioned file-level side list; original node/property order is preserved. Missing names/types/values may be absent on partial nodes; consumers must handle them when diagnostics exist.
- Recovery synchronizes at line/block boundaries, preserves successfully parsed content, and includes lexer diagnostics. Enforces properties before children, props/variants/root component ordering, states after screen elements, and unmixed screen variant bodies.
- Added six failing syntax fixtures with expected code/line/column JSON: DAC001, DAC003, DAC020, DAC030, DAC033 and DAC036. Tests load these expectations.

## Decisions and limits

- Invalid-character run coalescing remains unchanged: lexer emits one diagnostic per invalid character. Avoided altering lexer recovery outside the permitted shared-helper extraction; lexer diagnostics pass through unchanged.
- `Photo-1` and other upper-name trailing garbage are rejected by line completion. Reserved profile segments are rejected in declarations and values, including targets lists.
- Parser traversal is forward-only, with constant-time ordering bookkeeping and no backtracking. Recursive block/list nesting is capped at 128 to avoid stack overflow on hostile inputs; deeper content diagnoses DAC001 (blocks) or DAC036 (lists) and recovers. This is an implementation safety limit, not a language decision. Frames necessarily cost their output size.
- No compiler barrel export, IR, lexer, diagnostics, decisions, or lead-owned `docs/handoff.md` changes. No agents started.

## Verification

Passed: `pnpm test` (114 workspace tests, 109 compiler tests), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `git diff --check`.

Parser tests cover all 17 listing files with zero diagnostics; native/components/extends/slots; interactions; name/comment retention; multiple errors with partial declarations; malformed upper names and reserved profiles; ordering; invalid lists; every seventh truncation of every listing source; 500 deterministic random token soups; 10,000 nested brackets and 1,000 nested blocks without throws; and a generated 20,000-element file under a 3-second budget.

Machine Node is 26.12.0; `.nvmrc` requests 26.13.0. Used installed Node and pinned pnpm 12.16.1, matching the environment limitation in `docs/handoff.md`.

## Open questions

- Catalog lacks general unexpected-token/missing-token/invalid-name/invalid-action/order/list-syntax codes. As the brief permits, DAC036 is the closest existing fallback, with syntax-specific messages. DAC001 covers missing required indented bodies and the nesting safety limit. A later catalog ticket can introduce dedicated codes.
- Semantic checks remain DES-14/DES-21: resolution, types, duplicate declarations/props, native roots, missing roots, slot rules, screen/base name agreement, required profile fields/targets, etc.
- Lead should wire parser exports, arrange cross-review, and update `docs/handoff.md` at merge.

## Review

Pending Claude cross-review by the lead.
