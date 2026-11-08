# Handoff: DES-40

Agent: codex · Branch: `codex/DES-40` · Date: 2026-11-08

Implementation commits: `9bf8c06` (shared reports), `779fe4c` (plugin UI), `7258bfc` (CLI forecast/docs), `9e10e85` (final verification assertions). Handoff committed separately.

## What changed

- Added pure `fidelityReport`, a shared serializable `FidelityReport`, mapping-only `forecastFidelity`, rendered-tree traversal and Markdown formatting in `packages/figma-plugin/src/fidelity.ts`. Counts native/composed/primitive occurrences separately, component instances/placeholders, share, >=90% result, per-screen totals and source-located gaps (id, component, reason, file, line, screen, state, profile). No-component share/pass is null/N/A.
- Actual reports inspect the resulting Figma nodes, not library import intentions or run-only counters. Placeholder nodes retain `dacFallback` reasons. Whole-flow results include unchanged frames, preserving counts and runtime reasons on a second export. Slot rollback is covered by counting only the surviving output.
- Both plugin buttons send the same actual report to the UI. UI renders a percentage with PASS/FAIL, per-screen table, gap list, file:line copy buttons and Copy report as Markdown. Clipboard API has a user-gesture webview fallback and visible failure state. Text is assigned via textContent.
- `dac export figma [path] [-o file] [--json]` writes its bundle and prints a clearly labelled forecast. JSON is one stdout object containing the shared report plus `output`; compiler diagnostics remain on stderr. Missing native mappings now permit bundle creation (consistent with existing plugin bundle validation), so they can be forecast and later become source-located placeholders. Invalid mappings and compiler errors still fail. A forecast below target does not fail the command.
- Updated plugin/CLI READMEs, snapshot for persisted fallback reasons, and tests for report math/boundary/N/A, missing mappings/variants/props/slots, actual linked instances and offline failures, unchanged flow exports, selected screens, exact listing counts, message payloads, CLI JSON, safe UI rendering and both clipboard paths.

## Decisions I made (and why)

- Use the brief's component denominator: instances / (instances + placeholders), excluding primitives, implementation frames, placeholder text, divider layers and library internals. Composed component frames count as placeholders and their rendered children count independently.
- Forecast covers every screen/variant, named state and target profile, matching Export whole flow. Build selected screens covers only selected default-screen trees. Repeated states/profiles count as separate exported occurrences.
- Corrected after review (lead option a): missing key/variant/slot mappings predict placeholders; omitted visual props are property gaps and do not reduce forecast or actual instance share. Every reason has a blocking/property-gap kind. No claim that sample published keys resolve. See Fixes below.
- Component-reference metadata does not count as an additional exported element (e.g. instance swaps); an empty List's rendered fallback does count. This matches the existing frame renderer.
- Read the approved Notion operating guide and the PRD metric; no applicable enabled Notion skill (only notion-setup). No Notion write: implementation state and verification are recoverable from this repository. No other agents started; only allowed files changed. Lead owns cross-review, docs/handoff.md, Linear and merge.

## Manual listing count

Counted source declarations/expanded empty-list fallback by hand, then asserted exact totals in `fidelity.test.ts`. Every screen targets all three profiles. ListingDetail and ListingDetail.empty each export default + inherited saved state; ContactSheet and ListingList export default only.

| Screen | Native per tree/profile | Primitives per tree/profile | State/profile copies | Exported native | Exported primitives | Forecast instances | Forecast placeholders | Actual fake instances |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ContactSheet | 4 | 1 | 3 | 12 | 3 | 12 | 0 | 12 |
| ListingDetail | 9 | 2 | 6 | 54 | 12 | 54 | 0 | 54 |
| ListingDetail.empty | 7 | 2 | 6 | 42 | 12 | 42 | 0 | 42 |
| ListingList | 10 | 5 | 3 | 30 | 15 | 30 | 0 | 30 |
| Total | | | | 138 | 42 | 138 | 0 | 138 |

- ContactSheet: Sheet, HostCard, two Buttons; one Stack.
- ListingDetail: NavBar, IconButton, ImagePager, Text, three AttributeRows, HostCard, Button; Stack and List. The nonempty List's `empty` reference is not rendered.
- ListingDetail.empty: NavBar, IconButton, ImagePager, Text, EmptyState, HostCard, Button; Stack and List. EmptyState is rendered once per copy.
- ListingList: NavBar and nine Texts; outer Stack, List and three item Stacks.
- Composed count is zero. Total 180 elements. Corrected after review: Detail's five property gaps (IconButton icon, ImagePager images/ratio, three AttributeRow icons) times six copies = 30 property-gap entries; empty variant's two gaps times six = 12. Forecast 138/138 = 100%, PASS, with 42 property-gap entries at seven source locations. Fake API resolves all sample keys/properties and editable slots: 138/138 = 100%, PASS, zero placeholders, 42 property-gap entries. Offline fake: zero instances, 138 placeholders, 0%, source-located import-failure reasons preserved after unchanged re-export.

## Open questions / limitations

- No real-Figma desktop smoke test: sample keys are deliberately unpublished. Fake API verifies report integration and actual node types, not real library availability or pixel fidelity. Follow the README against a real published library for the human smoke run.
- Forecast cannot verify actual property names, variant combinations, fonts, remote keys or slot editability; runtime failures remain actual placeholders. It explicitly reports its uncertainty.
- Available Node is 26.12.0; `.nvmrc` requests 26.13.0 (same pre-existing environment mismatch as DES-38/44). Used available Node and pinned pnpm 12.16.1.

## How to verify

- `pnpm --filter @dac/figma-plugin test` — 74 tests.
- `pnpm --filter @dac/cli test` — 88 tests.
- `pnpm test` — 714 tests across all nine test packages/apps.
- `pnpm lint`, `pnpm typecheck`, `pnpm format:check`.
- `pnpm --filter @dac/figma-plugin build`.
- `git diff --check`.
- `pnpm exec dac export figma fixtures/listing -o /tmp/des40-listing.bundle.json --json` prints the forecast; load the bundle into the plugin for actual results.

Initial full test run passed; lint found three test-only issues, fixed. Final complete gate rerun exited 0: all 714 tests, lint, typecheck, format:check and plugin build passed.

## Review

Reviewer: claude. Ran: `pnpm test` (all pass), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, plugin build: all green. `dac export figma fixtures/listing` (text and `--json`) runs; output headline is "Forecast fidelity: 69.6% — FAIL", JSON has `mode: "forecast"`, 180/138/42, 42 unmapped.

### Blocking

1. **Forecast and exporter use different rules for unmapped props.** Explains the whole 42-element gap (96/138 vs 138/138).
   - `fidelity.ts:129-136` (`mappingGaps`) turns "props without Figma mappings" into a reason, and `forecastFidelity` (`fidelity.ts:160-163`) counts any reason as a placeholder (`instance: reasons.length === 0`).
   - Real exporter: `frames.ts:266-275` does `report.instances++` first, then only `warn(...)` for omitted props and returns the instance. Missing key, missing variant, missing slot, unresolved prop all throw (`frames.ts:200-212`, `library.ts:121-124,138`) and become placeholders. Omitted props never do.
   - All 42 forecast placeholders are this case only (verified in the output: every entry is `Props without Figma mappings`): `figma.json` has `IconButton.props = {}` (no `icon`), `ImagePager` has only `scroll`/`snap` (no `images`, `ratio`), `AttributeRow` has `label`/`value`/`badge` (no `icon`). Sources: ListingDetail.dac:14 (icon), :19 (images, ratio), :34, :38, :43 (icon); ListingDetail.empty.dac:12 (icon), :17 (images, ratio). ListingDetail 5 gaps x 6 (2 states x 3 profiles) = 30, empty 2 x 6 = 12.
   - So: forecast is too strict relative to the exporter. The sample mapping is also genuinely incomplete (icon/images/ratio are never mapped), but the exporter does not treat that as a placeholder, and the "actual" report then says 100% PASS while still listing the same 42 gaps. Brief requires same rules; they differ.
   - Fix (pick one, then update README/handoff/tests): (a) recommended: split reasons into blocking (key/variant/slot) vs non-blocking (omitted props). Forecast counts only blocking ones as placeholders; omitted props stay in `unmapped` with a `severity`/`kind` field, shown in UI/Markdown/CLI as "property gaps". Listing forecast becomes 138/138 = 100%, matches fake run. Or (b) make the exporter also demote such an instance to a placeholder/degraded (changes DES-38 behaviour, out of this ticket's files). Add one test that asserts forecast share == actual share on the listing with the sample mapping and with a mapping missing a variant.
   - The "conservative forecast" decision in the handoff and the README/UI text ("Any mapping gap counts as a forecast placeholder; actual exports may retain library defaults") document the divergence rather than remove it; with (a) that text goes away.

### Non-blocking

- `frames.ts:268-270` omitted-prop filter does not skip `value.kind === 'none'`, `mappingGaps` (`fidelity.ts:126`) does. Warning text vs report can differ for `none` props. Align (frames.ts is in allowed files).
- Forecast ignores checks the exporter does at import time: variant prop value validity and property-name matching (`library.ts:125-170`), instance-swap resolution. Forecast can therefore be optimistic there. Already stated in handoff; fine, but the text should say "mapping-only" (it does).
- Manual count verified: IR totals 180 = 138 native + 42 primitives, per-screen 12/54/42/30 native and 3/12/12/15 primitives, matches the handoff table; `List.empty` reference not rendered in nonempty ListingDetail is consistent with `renderedChildren`. file:line on every entry points at the element's source line (checked ListingDetail.dac lines 14, 19, 34, 38, 43).
- Plugin UI (`report-ui.ts`): headline shows percentage plus PASS/FAIL/N/A vs 90%, per-screen table, gap list with a `file:line` copy button each, "Copy report as Markdown" with execCommand fallback and visible failure state; text via `textContent`. OK.
- CLI is labelled forecast in both text (headline + disclaimer) and JSON (`mode`). Does not fail below target. OK.
- Repeated state/profile copies inflate the list (42 entries for 7 source locations). Consider grouping by `file:line` in UI/CLI text; not required.

Verdict: blocking item 1 must be resolved before merge; everything else is mergeable.


## Fixes

Worker follow-up (2026-11-08), implementing lead option (a). Code/tests/docs commit: `0c85b37`; handoff committed separately. The manual inventory and decision above are corrected; Claude's original review is preserved as the historical finding.

- Shared `FidelityReason` now carries `kind: "blocking" | "property-gap"`. Missing mappings/variants/slots and composed frames are blocking; actual runtime import, unresolved-property and slot failures are also blocking. Omitted props are property gaps. Forecast counts only blocking reasons as placeholders. Both JSON modes retain every occurrence with its kind, file:line, id, component, reason and screen/state/profile.
- UI, Markdown and CLI text show separate **Unmapped elements (blocking)** and **Property gaps** sections. They group repeated entries by file:line within each kind, retain occurrence counts, distinct reasons and element/context details, and keep source-copy and Markdown-copy controls. Removed the ungrouped fallback dump from the plugin status message; structured UI supplies those reasons. Removed the old forecast wording from active docs/report text.
- `frames.ts` omitted-prop warning filter now skips none-valued props, matching `mappingGaps`. Regression coverage proves no warning or property-gap entry for such a prop.
- Listing sample forecast and fake-API actual now both yield 138 instances / 138 components = 100%, zero placeholders; 180 total elements (138 native + 42 primitives), with 42 property-gap occurrences grouped at seven source locations. The per-screen forecast inventory above now matches actual counts.
- Removing `Text.title` from the mapping predicts 21 placeholders and 117 instances (84.8%); the successful-library fake produces the identical share and counts. Missing-variant reasons are blocking while the 42 existing property gaps stay separately typed. Tests assert forecast/actual equality for both sample and missing-variant cases.
- Added UI grouping/copy tests preserving blocking vs property-gap reasons and multiple profile/state contexts. CLI tests verify kind fields on all 42 property-gap JSON entries, seven grouped text entries, 100% headline, and blocking missing-key entries.

Verification after the fix:

- Core fidelity tests after reason split: 6 passed.
- Plugin package after grouping/UI changes: 77 passed; CLI package: 88 passed.
- Final full gate exited 0: `pnpm test` (717 tests), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm --filter @dac/figma-plugin build`.
- `git diff --check` passed. No agents started; only brief-allowed files edited. Real-Figma smoke test and existing Node-version limitation remain as noted above. Ready for lead/reviewer verification.
