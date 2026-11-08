# DES-14 handoff

Author: Codex, 2026-11-08. Branch: `codex/DES-14`.

## Status

Work is continuing. Steps 1–4 are complete. The lowerer resolves names, expands effective components and slots, assigns pinned/path ids, and emits state overrides/effects plus screen variant trees with inherited targets and states. Replacement variants report DAC031 when an inherited state pin is absent. Steps 5–7 remain.

## Known gaps

- Component instance expansion and effective prop resolution are incomplete. The listing fixture does not yet lower to a `Project` accepted by the IR validator.
- State override groups/effects, component and screen inheritance/variants, slot projection and `children/` ids, explicit id pinning, component-reference `#prop[n]` expansion, full name resolution, semantic diagnostics, warning emission, and a complete cross-file symbol index are not implemented.
- IR validation errors currently use a generic DAC036 fallback rather than catalog-specific, source-located diagnostics.
- No listing IR snapshots, error fixtures, or large-project complexity test were added. The hand-written ListingDetail IR remains unchanged.
- No schema changes were needed for the primitive case; this does not establish that the requested v0.2.1 schema changes are complete.

## Verification

After step 4: `pnpm test` (179 workspace tests; 147 compiler tests), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` all pass.

## Next work

Continue in the requested order: component-reference values; complete symbol index; snapshots, v0.2.1 ListingDetail and fixtures/performance coverage.
