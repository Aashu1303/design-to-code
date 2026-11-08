# DES-31 — Semantic IR diff engine

Worker: Codex. Branch: `codex/DES-31`. Ready for Claude cross-review; no other agents started.

## What changed

- Added pure `diffProjects(before, after)`, typed change records, readable labels, plain text and JSON v1 rendering in `packages/compiler/src/diff/`. Public compiler exports added.
- Covers screen add/remove/targets; element add/remove/parent or order moves/props/variants/component swaps; states; effective component definitions (props/defaults/variants); per-theme tokens; interaction targets/presentation/trigger/actions.
- Stable screen pins match first. Signature queues reconcile automatic-id renumbering, followed by id and sibling-position fallbacks. Relative surviving sibling ranks avoid insertion/removal move churn. Traverses children and component-valued props.
- 25 compiled before/after fixture pairs with expected kind lists and full-record snapshots; demo edits include HostCard, variant, state, navigation and section reorder. Tests check deterministic results, input immutability, source relocation, text/JSON and a 4,000-row insertion producing exactly one addition.
- JSON contract and matching behavior documented in `packages/compiler/src/diff/README.md`.

## Decisions / limitations

No language, IR schema or recorded decision changes.

- Equality ignores source spans and provenance; change records retain available ranges. Token ranges are unavailable in the IR.
- Effective DS defaults can cause both definition and instance changes; state comparisons include resolved effects. Added/removed subtrees list materialized descendants; screen additions/removals are single records.
- Identical unpinned elements have ambiguous identity; signature ties use traversal order. Simultaneous content and structure edits use documented fallbacks. Pins preserve reliable identity across arbitrary edits.
- Profile declarations, DS metadata and screen inheritance metadata alone are outside the requested change categories.
- Machine has Node 26.12.0 versus requested 26.13.0; pnpm is pinned 12.16.1. No runtime or unrelated files changed.

## Verification

Passed on final source:

- `pnpm test`: 463 workspace tests, including 308 compiler tests (27 diff tests).
- `pnpm lint`
- `pnpm typecheck`
- `pnpm format:check`
- `git diff --check`

Focused: `pnpm --filter @dac/compiler exec vitest run src/diff`.

Commits: `493fc81` implementation; `cbe7a1c` matching/tests/docs; handoff committed separately.

## Review

Pending Claude cross-review by the lead. Worker did not edit `docs/handoff.md`, CLI, MCP or other compiler modules beyond the allowed export.
