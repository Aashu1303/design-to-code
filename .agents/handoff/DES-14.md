# DES-14 handoff

Author: Codex, 2026-11-08. Branch: `codex/DES-14`.

## Status

Implementation complete. All DES-14 acceptance criteria are covered by the compiler lowerer, listing snapshot/equivalence checks, error fixtures, and scale test.

## Changes

- Added the AST-to-IR lowerer, declaration and name resolution, component inheritance and template expansion, effective defaults and instance values, slot projection, stable path/pinned IDs, state overrides/effects, screen variants, component-reference values, and cross-file symbol indexing.
- Added lowerer semantic checks and catalog diagnostics, including a failing fixture for DAC025. Existing parser error fixtures remain unchanged.
- Added listing-project IR snapshot coverage and exact compilation comparison against the hand-written ListingDetail target.
- Updated `fixtures/listing/ir/ListingDetail.ir.json` to the v0.2.1 `children/` id segment and actual effective IR, including slot props omitted by the old hand-written file.
- Regenerated `packages/figma-plugin/fixtures/listing.bundle.json` with `pnpm --filter @dac/figma-plugin sample` after lead authorization; no other Figma plugin files were changed.
- Added a 10,000-element generated screen test. Sibling numbering uses per-type counters rather than rescanning earlier siblings.
- Corrected IR checking to accept the declared `children` prop.

## Verification

- `pnpm test`: passes (all workspace suites, including preview and Figma plugin).
- `pnpm lint`: passes.
- `pnpm typecheck`: passes.
- `pnpm format:check`: passes.
- `git diff --check`: passes.

## Review

Pending cross-review by Claude per the worker protocol.
