# DES-14 handoff

Author: Codex, 2026-11-08. Branch: `codex/DES-14`.

## Status

Partial implementation; acceptance criteria are not met and this is not ready to merge. I added `compile(files)` in `packages/compiler/src/lower/index.ts` as the lowering entry point, with parser diagnostic aggregation, basic profile/component/screen conversion, primitive screen elements, and a declaration/reference symbol list. Initial tests cover a valid primitive screen and parser failure handling.

## Known gaps

- Component instance expansion and effective prop resolution are incomplete. The listing fixture does not yet lower to a `Project` accepted by the IR validator.
- State override groups/effects, component and screen inheritance/variants, slot projection and `children/` ids, explicit id pinning, component-reference `#prop[n]` expansion, full name resolution, semantic diagnostics, warning emission, and a complete cross-file symbol index are not implemented.
- IR validation errors currently use a generic DAC036 fallback rather than catalog-specific, source-located diagnostics.
- No listing IR snapshots, error fixtures, or large-project complexity test were added. The hand-written ListingDetail IR remains unchanged.
- No schema changes were needed for the primitive case; this does not establish that the requested v0.2.1 schema changes are complete.

## Verification

Passed: `pnpm test` (169 workspace tests), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check`. The compiler-specific suite has 139 tests.

## Next work

Complete the lowerer before review: resolve declarations and names first, expand component templates with effective values and slots, assign path and pin ids, resolve states and screen variants, emit source-ranged semantic diagnostics and symbol entries, then add fixture snapshots/error fixtures and run the full required checks. ListingDetail needs to match the hand-written IR after applying v0.2.1 id changes.
