# DES-14 handoff

Author: Codex, 2026-11-08. Branch: `codex/DES-14`.

## Status

Work is continuing. Steps 1–3 are complete. The lowerer builds cross-file declarations and resolves names; expands composed roots, effective props, inheritance, and slot children; and assigns per-type path ids plus explicit pins. Pinned screen elements restart at the screen prefix, slot children use `children/`, and duplicate pins emit DAC012 at the second pin range. `ir/check.ts` permits a declared `children: Slot` prop, which the previous generic prohibition incorrectly rejected. Steps 4–7 remain.

## Known gaps

- Component instance expansion and effective prop resolution are incomplete. The listing fixture does not yet lower to a `Project` accepted by the IR validator.
- State override groups/effects, component and screen inheritance/variants, slot projection and `children/` ids, explicit id pinning, component-reference `#prop[n]` expansion, full name resolution, semantic diagnostics, warning emission, and a complete cross-file symbol index are not implemented.
- IR validation errors currently use a generic DAC036 fallback rather than catalog-specific, source-located diagnostics.
- No listing IR snapshots, error fixtures, or large-project complexity test were added. The hand-written ListingDetail IR remains unchanged.
- No schema changes were needed for the primitive case; this does not establish that the requested v0.2.1 schema changes are complete.

## Verification

After step 3: `pnpm test` (177 workspace tests; 145 compiler tests), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` all pass.

## Next work

Continue in the requested order: states and screen variants; component-reference values; complete symbol index; snapshots, v0.2.1 ListingDetail and fixtures/performance coverage.
