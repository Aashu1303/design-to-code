# DES-50 handoff

Branch: `codex/DES-50`; implementation commit: `3bc3a22`.

## Changes

- Native instances without explicit width fill vertical auto layout parents, including staged slot children. Horizontal parents retain library sizing; explicit width wins.
- Slot defaults are removed only after all DAC children build and append successfully. Failure rollback keeps defaults; no DAC children preserves library content.
- Both export paths infer sheet/modal presentation with the preview rule. Overlay frames are transparent, omit safe-area padding, hug height, and modals hug width. Flow hashes include presentation and a renderer version so existing exports receive fixes without forced refresh. Frame identity, designer positions, and overlay reactions remain intact.
- Both export paths place new frames 80 pixels beyond all existing top-level page content.
- Regressions cover slot sizing/default replacement/preservation/failure, explicit widths, overlay re-export, canvas placement, and Rasoi AppCard slots/BillLineRow fill.

## Validation

Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, and `pnpm format:check` passed. After the final additional regression, plugin suite passed: 7 files, 106 tests. Lint, typecheck, formatting rerun after final edits also passed. `git diff --check` passed.

## Decisions and open questions

No language or architecture decisions changed; edits limited to allowed files. Real Figma smoke verification remains for the human: the fake checks sizing modes and fills, not calculated auto layout geometry. Cross-review and shared `docs/handoff.md` updates remain with the lead per worker workflow.

## Review

Pending lead-assigned Claude cross-review.
