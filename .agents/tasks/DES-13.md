# DES-13: Recursive-descent parser to AST

Linear: https://linear.app/design-to-code/issue/DES-13
Assignee: codex   Reviewer: claude
Branch: codex/DES-13   Worktree: ../design-to-code-codex-DES-13

## Goal
Parse the lexer's token stream (`lex()` in `packages/compiler/src/lexer`) into an AST that mirrors the source exactly. The AST feeds lowering (DES-14), the formatter (DES-15) and the language server (DES-42), so it must survive half-typed files.

## Read first
- AGENTS.md
- docs/spec.md v0.2 (frozen) + v0.2.1: sections 2-7 and 10 (EBNF) are normative for syntax; section 13
- docs/errors.md: catalog v0.2. Use only catalog codes; syntax errors are yours, semantic checks (unknown component, token, prop type...) are DES-14/DES-21, not here
- packages/compiler/src/lexer/index.ts and .agents/handoff/DES-11.md (token kinds, recovery, review notes)
- packages/compiler/src/diagnostics.ts (Diagnostic, SourceRange; ranges count UTF-16 units, displayed column counts code points)
- fixtures/listing/ (every .dac file must parse)

## Allowed files
- packages/compiler/src/parser/** (new): AST types, parser, tests
- packages/compiler/src/diagnostics.ts only to extract a shared diagnostic/frame helper reused by lexer and parser (move the lexer's frame code there; keep lexer behaviour and tests identical)
- packages/compiler/src/lexer/index.ts only for that helper extraction
- fixtures/errors/** (new): one failing `.dac` fixture per syntax error code you emit, with expected diagnostics
- .agents/handoff/DES-13.md (new)

Do not edit packages/compiler/src/index.ts or src/ir/**: the lead wires the export at merge.

## Acceptance criteria
- [ ] `parse(source, file)` (or `parse(tokens)`) returns `{ ast, diagnostics }`; lexer diagnostics are included
- [ ] Top-level `use`, `component` (props, variant, native, children slot, extends), `screen` (targets, extends `Base.variant`), `profile`
- [ ] Elements with variant, property blocks, children, `on <event>: <action>` (`go X [as sheet|modal]`, `back`, `state`), `state` blocks, component-ref and list values, token/asset/enum refs
- [ ] Enforces "properties before children" and the other syntax rules with catalog codes
- [ ] Error recovery: several errors per file; never throws on any input (add a small fuzz/property test over random token soup and truncations of the fixtures)
- [ ] A file with errors returns a partial AST for everything that parsed
- [ ] Every node has a range, and every name (component, variant, prop, token, id/pin, screen in `go`, state in `state`, profile) keeps its own exact range
- [ ] Comments kept with positions (attached to nodes or as a side list) so `dac fmt` can restore them
- [ ] Lexer deferrals handled: reject `Photo-1` style names (UPPER followed by NUMBER), reserved words inside profile names; decide invalid-char run coalescing and note it
- [ ] All fixtures/listing files parse with zero diagnostics; each emitted syntax code has a failing fixture in fixtures/errors
- [ ] Parser is linear in input size (no backtracking blowups); a test on a large generated file
- [ ] `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## Out of scope
- Name resolution, type checks, ids, IR lowering (DES-14). Formatter (DES-15).
- Changing the spec or catalog. If a syntax error has no code, use the closest code, and list the gap under "Open questions".

## When done
Commit on your branch (if the sandbox blocks git, leave changes uncommitted and say so), write .agents/handoff/DES-13.md, report with `hc send`, and stop.
