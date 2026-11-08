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
- A forecast is conservative: any absent key/variant/property/slot mapping counts as a forecast placeholder. Actual exports can keep a linked instance with library defaults for absent visual prop mappings; those property gaps remain in the unmapped list without reducing the actual instance count. Both UI and docs explain this difference. No claim that sample published keys resolve.
- Component-reference metadata does not count as an additional exported element (e.g. instance swaps); an empty List's rendered fallback does count. This matches the existing frame renderer.
- Read the approved Notion operating guide and the PRD metric; no applicable enabled Notion skill (only notion-setup). No Notion write: implementation state and verification are recoverable from this repository. No other agents started; only allowed files changed. Lead owns cross-review, docs/handoff.md, Linear and merge.

## Manual listing count

Counted source declarations/expanded empty-list fallback by hand, then asserted exact totals in `fidelity.test.ts`. Every screen targets all three profiles. ListingDetail and ListingDetail.empty each export default + inherited saved state; ContactSheet and ListingList export default only.

| Screen | Native per tree/profile | Primitives per tree/profile | State/profile copies | Exported native | Exported primitives | Forecast instances | Forecast placeholders | Actual fake instances |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ContactSheet | 4 | 1 | 3 | 12 | 3 | 12 | 0 | 12 |
| ListingDetail | 9 | 2 | 6 | 54 | 12 | 24 | 30 | 54 |
| ListingDetail.empty | 7 | 2 | 6 | 42 | 12 | 30 | 12 | 42 |
| ListingList | 10 | 5 | 3 | 30 | 15 | 30 | 0 | 30 |
| Total | | | | 138 | 42 | 96 | 42 | 138 |

- ContactSheet: Sheet, HostCard, two Buttons; one Stack.
- ListingDetail: NavBar, IconButton, ImagePager, Text, three AttributeRows, HostCard, Button; Stack and List. The nonempty List's `empty` reference is not rendered.
- ListingDetail.empty: NavBar, IconButton, ImagePager, Text, EmptyState, HostCard, Button; Stack and List. EmptyState is rendered once per copy.
- ListingList: NavBar and nine Texts; outer Stack, List and three item Stacks.
- Composed count is zero. Total 180 elements. Detail's five mapping gaps (IconButton icon, ImagePager images/ratio, three AttributeRow icons) times six copies = 30 forecast placeholders; empty variant's two gaps times six = 12. Forecast 96/138 = 69.565...%, displayed 69.6%, FAIL. Fake API resolves all sample keys/properties and editable slots: 138/138 = 100%, PASS, zero placeholders, 42 property-gap entries. Offline fake: zero instances, 138 placeholders, 0%, source-located import-failure reasons preserved after unchanged re-export.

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

Pending lead-assigned Claude cross-review. Worker stopped after commit and `hc send t1` report, per brief.
