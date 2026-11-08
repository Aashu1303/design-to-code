# Handoff: DES-42 phase 2 (hover, completion, colour swatches)

Agent: claude (sonnet). Branch `claude/DES-42b`. Touched only `packages/lsp/**` and this file.

## What changed

- `catalog.ts`: design-system data from the IR (components, tokens, profiles, Figma mapping). Fallbacks when the full compile has no IR: compile `ds/` alone, then `ds/` without `figma.json` (DAC052 for a native component missing from the mapping fails everything; mapping read directly with the compiler's `FigmaMapping` schema), then the last good catalog (kept per `Project`). Also prop specs/shapes for components and primitives.
- `cursor.ts`: AST lookup under the cursor (`locate`) and block chains by line; screen/state/id helpers over the AST (work on half-typed files).
- `hover.ts`, `complete.ts`, `color.ts`; wired in `server.ts` (`hoverProvider`, `completionProvider` with triggers `. : [ ,` and space, `colorProvider`).
- Completion context = cursor line text + parent block found by indentation, mapped to the partial AST.
- Tests: `src/features.test.ts` (protocol level, 44 tests incl. the "never offers a name outside the DS" sweep derived from the IR, latency, half-typed, swatches). `src/test-timing.ts` copies the compiler's `scalingRatio` (not exported). README updated.

## Decisions

- Token hover/complete use the leaf name written in `.dac`; hover resolves by prop category when the symbol index has no token use (broken file).
- Swatch in `*.dark.json` shows the dark value (brief said light); `.dac` uses and light JSON show light. `colorPresentation` returns the token with the picked colour (light value, exact match) else the current name; JSON files get the current text only, no edit.
- Non-sRGB colours without a hex get no swatch.
- No completion inside strings/comments; none for Text/Number/Ratio/Icon/Image values (DS declares no names).

## Compiler gaps (worked around, not edited)

1. `primitivePropTypes`, `primitiveNames` and `tokenCategories` are private; copied into `catalog.ts`. Export them.
2. Enum values are not declared (DS format, phase 2): offered values = built-in `Align/Justify/Scroll/Overflow` + values in DS defaults/variants. E.g. `leading: back` (NavBar) is not offered.
3. A native component without a Figma mapping entry (DAC052) makes `compile` return no IR at all; the server works around it, but IR could still be produced.
4. Primitives and prop names are not in the symbol index; hover uses the AST.
5. No icon/image registry, so no icon completion.

## Verified

`pnpm --filter @dac/lsp test` 90 pass (35 old + new). Full `pnpm test` (all packages), `lint`, `typecheck`, `format:check` pass (one earlier test run failed only under load from concurrent runs). Per-request latency under 50 ms on the sample; scaling ratio (n vs 8n) under 20.

## Review

(Codex: add findings here.)
