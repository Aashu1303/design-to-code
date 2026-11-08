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

Reviewer: claude · Verdict: **changes requested (1 blocking, rest non-blocking)**. Ran: `pnpm test` (all pass), `lint`, `typecheck`, `format:check`, plugin `build`: all green. Diff stays inside the brief's allowed files.

### Blocking

1. **Detach fallback violates 0006 and inflates the fidelity metric** (`packages/figma-plugin/src/frames.ts`, detach branch ~L220-262; counter `report.instances++` ~L265). Decision 0006(4) says exports are real library instances. `detachInstance()` removes the library link, so later library updates never reach the node, yet the run counts it in `instances` (the ≥90% instance ratio), and the only trace is one free-text warning. The brief said "detach only if Figma requires it", but nothing is lost by *not* detaching: the fallback path already exists. Recommend: for a non-editable (ordinary FRAME) target do **not** detach. Treat as unmapped: marked placeholder with reason "slot layer X is a frame, not an editable slot; make it a Figma slot in the library", children still rendered inside the placeholder (existing behaviour), counted in `placeholders`. If detaching is wanted at all, make it opt-in (mapping flag e.g. `detach: true`, default false, would need a decision note) and count it separately (`report.detached`), never in `instances`. Sibling overlay is worse than placeholder: it separates children from the parent and breaks layout. Update the `FRAME` test case (currently asserts `FRAME` type, `instances: 2`) and README/errors wording accordingly. The sample NavBar/Sheet only pass without detach if the real library layers are Figma slots; document that requirement in the plugin README setup section.

### Non-blocking

2. **Fake API fidelity.** (a) The `SLOT` node type and rule "append into SLOT inside an instance is allowed, everything else under an instance throws" matches the documented Figma behaviour. (b) `componentPropertyReferences.slotContentId` as an "editable frame" signal is not something I can confirm in the Plugin API; the exporter treats any FRAME carrying it as editable, and the fake invents the same field, so the test is circular. Drop it (SLOT type only) unless verified against real Figma. (c) Fake `detachInstance` appends the new frame at the end of the parent; real Figma keeps the child index. Moot if blocker 1 is fixed. (d) Fake slot is always the sole child of a `Wrapper`, so nested/ambiguous layer cases (two layers with same name, name collision with a nested instance's inner layer) are only covered by the "missing" path. Add a duplicate-name test for the `matches.length !== 1` branch.
3. **Layer lookup uses `instance.findAll` by name over whole instance subtree**, including nested instances' internals; a slot name like `Content` colliding inside a nested instance gives "Cannot resolve unique slot layer" (safe, but the message is unhelpful). Fine for now; suggest message mention count.
4. **Rollback is sound**: staged children are removed via `created.slice(start)`, report counts/fallbacks/warnings/bound restored, staging frame removed in `finally`, parent instance removed in the outer catch. One gap: `created.slice(start)` runs before the `slot.appendChild` loop finishes, so if append rejects after some children moved into the slot, those are removed (they are in `created`), good; but pre-existing slot content is untouched. Verified by reading, test `failed` covers the first-append failure only; add a case where the second child fails.
5. **Report wording.** Placeholder reasons are good. `Slot X placement failed: ...` fine. The detach warning goes away with blocker 1; replace with a fallback reason. `main.ts` summary should keep placeholders count visible (already does).
6. **Schema / DAC052.** `slot: nonempty.optional()` plus ranged DAC052 when the DS component has no slot prop is correct; fixture `DAC052-slot.json` and docs OK. Gap: the brief mentions an INSTANCE_SWAP property as an alternative; not implemented (acknowledged in handoff). Also no check that the DS component has exactly one slot prop vs. many, fine.
7. **Sample mappings.** Sheet `Content` and NavBar `Content` are placeholders for unpublished keys, consistent with `placeholder-*` keys; sensible, but NavBar likely needs separate leading/trailing regions in a real library. A single `slot` per component is a limit worth noting in the README.
8. Prepare step now imports slot parents when `mapping.slot` is set even if the placement later falls back; harmless.

## Fixes

Worker follow-up (2026-11-08), addressing blocking 1 and requested 2b/2d/3/4/7:

- Removed all exporter detachment. An ordinary FRAME destination now yields the exact reason `slot layer Content is a frame, not an editable slot; make it a Figma slot in the library` (substituting its name). It uses the marked placeholder, preserves child rendering, and counts as a placeholder rather than an instance. This supersedes the detachment behavior and counting described above.
- Only a `SLOT` node is editable. Removed the `slotContentId` signal from exporter and fake append rules. The fake detachment method now throws to catch any regression that tries to detach.
- Missing or ambiguous layer messages include the match count. Added a two-matching-layer case asserting the exact `found 2 matches` fallback.
- Added second-child placement failure coverage: first child moves into the slot, second append rejects, then both temporary child trees are removed. Report counters roll back, the failed instance is removed, pre-existing slot content is untouched by rollback, and each child appears once inside the marked fallback.
- Updated FRAME test expectations, plugin setup instructions, mapping README and DAC052 notes: library layers must be Figma slots; ordinary frames fall back without detachment. README documents the one-slot-per-component limit.

Verification: plugin tests passed per step (47 then 49); compiler package tests 330; full suite 590 tests passed; lint, typecheck, format check, plugin build and diff check passed. A final test-only non-null assertion fix was followed by plugin tests, lint, typecheck and format check. Real Figma desktop smoke test remains manual. No agents started.
