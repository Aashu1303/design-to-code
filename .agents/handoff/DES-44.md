# Handoff: DES-44

Agent: codex · Branch: `codex/DES-44` · Date: 2026-11-08

Implementation commits: `542be34` (mapping validation), `a2b0158` (placement, tests, fixtures, documentation). Final handoff commit also contains the fake API lint cleanup.

## What changed

- Optional component-level mapping `slot: "Content"` names a unique descendant layer. Loader emits ranged DAC052 if the component has no declared slot; omission is a warning-free fallback. Empty names fail the schema. Added DAC052 slot fixture and tests.
- Library preparation now imports mapped slot parents. Export resolves the layer after variant/property overrides, keeps editable Figma slots linked, and appends staged child frames in IR order. Child sizing uses the existing IR sizing path and the slot's layout direction; library layout remains intact.
- Ordinary frame layers cannot accept new instance children. These exports detach the parent instance, preserve its visuals/layout, mark `dacDetached=true`, and report the removed library link in warnings. Missing/ambiguous layers, wrong types and failed placement use marked placeholders with source-located reasons. Failed placement removes intermediate children and rolls back their report counts before rebuilding the fallback.
- Fake library includes nested layers, name queries, editable slots, ordinary frame append restrictions, detachment and rejected placement. Listing Sheet/NavBar remain linked instances with populated editable slots when sample keys resolve. Tests cover ordinary-frame detachment, missing/wrong layers, placement failures, silent unmapped fallback, and restricted instance append.
- Added Sheet/NavBar sample slot mappings, regenerated the listing bundle, and updated mapping/plugin docs and DAC052 notes.

## Decisions I made (and why)

- Use the brief's named-layer alternative; INSTANCE_SWAP slot targets are not implemented. Existing INSTANCE_SWAP prop behavior is unchanged. A Figma SLOT node (or frame carrying `slotContentId`) can accept content without detachment, unlike an ordinary frame sublayer.
- Preserve existing slot contents and append DAC children. No library visuals/default content are silently deleted.
- Stage child trees outside the instance before placing them, so building nested trees does not mutate locked instance structure. On rejection the exporter preserves all DAC children through the existing fallback.
- Run report `instances` counts successfully imported native elements, including ordinary-frame targets subsequently detached; detachment is explicitly marked and listed in warnings.
- Figma's current official component-property guide documents editable slot append: https://developers.figma.com/docs/plugins/working-with-component-properties/#use-component-properties-in-instances . Detachment API: https://developers.figma.com/docs/plugins/api/InstanceNode/ . No syntax, IR, or decision changes.

## Open questions

- Real Figma desktop/library smoke testing remains manual; sample keys are intentionally unpublished. Existing library setup workflow is in the plugin README. Older Figma environments may reject editable-slot placement; rejection safely falls back and reports the reason.
- Available Node is 26.12.0 versus `.nvmrc` 26.13.0 (same mismatch recorded by DES-38). pnpm is the pinned 12.16.1.
- Lead owns cross-review, docs/handoff.md, Linear and merging. No other agents started; no files outside the brief edited. No Notion write because this state is recoverable from the repository.

## How to verify

Passed:

- Compiler package tests: 330.
- Plugin package tests: 47.
- Full `pnpm test`: 588 across all packages/apps.
- `pnpm lint`, `pnpm typecheck`, `pnpm format:check`.
- `pnpm --filter @dac/figma-plugin sample` and `pnpm --filter @dac/figma-plugin build`.
- `git diff --check`.

The final lint-only fake-ancestor traversal cleanup was followed by plugin tests, lint, typecheck and format checks. Full suite passed immediately before that cleanup.

## Review

Pending Claude cross-review by the lead. Worker stopped after committing and reporting to t1.
