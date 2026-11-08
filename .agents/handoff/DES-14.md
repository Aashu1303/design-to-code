# DES-14 handoff

Author: Codex, 2026-11-08. Branch: `codex/DES-14`.

## Status

Work is continuing. Step 1 is complete: the lowerer builds a cross-file declaration table and reports catalog-coded unknown component, component variant, navigation target and target profile errors with source ranges. It rejects repeated `use` declarations, profiles/screens with misplaced interactions, `children:` properties, duplicate declarations (DAC036; the catalog has no duplicate-declaration code), and basic screen variant base errors. Variant names and states are scoped to their owner. Other steps remain incomplete.

## Known gaps

- Component instance expansion and effective prop resolution are incomplete. The listing fixture does not yet lower to a `Project` accepted by the IR validator.
- State override groups/effects, component and screen inheritance/variants, slot projection and `children/` ids, explicit id pinning, component-reference `#prop[n]` expansion, full name resolution, semantic diagnostics, warning emission, and a complete cross-file symbol index are not implemented.
- IR validation errors currently use a generic DAC036 fallback rather than catalog-specific, source-located diagnostics.
- No listing IR snapshots, error fixtures, or large-project complexity test were added. The hand-written ListingDetail IR remains unchanged.
- No schema changes were needed for the primitive case; this does not establish that the requested v0.2.1 schema changes are complete.

## Verification

After step 1: `pnpm test` (171 workspace tests; 141 compiler tests), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` all pass.

## Next work

Continue in the requested order: component expansion and slots; path/pin ids; states and screen variants; component-reference values; complete symbol index; snapshots, v0.2.1 ListingDetail and fixtures/performance coverage.
