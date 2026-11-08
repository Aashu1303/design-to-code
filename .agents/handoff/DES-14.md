# DES-14 handoff

Author: Codex, 2026-11-08. Branch: `codex/DES-14`.

## Status

Work is continuing. Steps 1–6 are complete. The symbol index records declaration and use entries for components, screens, profiles, tokens (including DTCG JSON under `tokens/` when supplied), variants, states and explicit ids, with exact name ranges. Step 7 remains.

## Known gaps

- Component instance expansion and effective prop resolution are incomplete. The listing fixture does not yet lower to a `Project` accepted by the IR validator.
- State override groups/effects, component and screen inheritance/variants, slot projection and `children/` ids, explicit id pinning, component-reference `#prop[n]` expansion, full name resolution, semantic diagnostics, warning emission, and a complete cross-file symbol index are not implemented.
- IR validation errors currently use a generic DAC036 fallback rather than catalog-specific, source-located diagnostics.
- No listing IR snapshots, error fixtures, or large-project complexity test were added. The hand-written ListingDetail IR remains unchanged.
- No schema changes were needed for the primitive case; this does not establish that the requested v0.2.1 schema changes are complete.

## Verification

After step 6: `pnpm test` (181 workspace tests; 149 compiler tests), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` all pass.

## Next work

Continue with listing snapshots, v0.2.1 ListingDetail and error/performance fixtures.
