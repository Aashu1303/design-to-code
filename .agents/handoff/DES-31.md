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

Reviewer: Claude. Branch `codex/DES-31` at `dd29754`. `pnpm test` (463), `pnpm lint`, `pnpm typecheck`, `pnpm format:check` all pass. Diff only touches allowed files. Probed with an uncommitted scratch test (deleted) against `fixtures/listing` edits and a 5,000-row synthetic screen.

Verdict: **engine is sound; no correctness blockers. One text-output bug (B1) should be fixed before DES-32 builds on `formatDiffText`.**

### Verified OK
- Identical inputs and empty/empty: no changes. Empty to full: whole-DS and screen additions, no crash.
- Insertion above unpinned siblings: exactly one `element added`, no cascade (also 5,000 identical rows, top insert).
- Row reorder, moving HostCard into List (`element moved`), variant change, unpinned `Text.title` to `Label` (`component swapped`), prop change on nested pinned instance, state added/changed, `go` presentation and target changes, `targets` change, screen variant (`.empty`) prop edits, DS prop/default change, DS variant change, token change per theme (light/dark separate lines), JSON v1 shape with before/after ranges on props.
- Deterministic (two runs equal in tests). Perf: 5,000 rows (insert, reverse, shuffle, all relabelled) each ~100 ms.
- Labels: `AttributeRow[Bedrooms]`, `Button[Contact owner]`, `IconButton[save]`, `List[attributes]` read well.

### Blocking
- **B1. `undefined` leaks into text for additions/removals.** `formatDiffText` for `token-changed` with a missing side prints `(undefined → {...})` (`index.ts` `display` uses `JSON.stringify(undefined)`). Seen for every token on empty to full: `token changed color.background.dark (undefined → {"type":"color",...})`. Also added tokens are reported as "changed", not added. Fix: render a missing side as `none`/omit, and say `added`/`removed` for tokens (or add `token-added`/`token-removed` kinds, which would also change the JSON enum, so decide before DES-32 consumes it).

### Non-blocking (designer readability)
- N1. Values print as raw JSON: icons `{"assetKind":"icon","kind":"asset","name":"heart"} → {...star}`, tokens `{"category":"type","kind":"token","name":"title"}`, colors with `components` arrays and hex, `targets` arrays. Add a value renderer: `icon heart → icon star`, `token type.title`, hex only, `[a, b]`. Biggest readability gain.
- N2. Moves carry no detail. `element moved ImagePager` does not say where. Moving `Space` below `ImagePager` reports two moves (both siblings). Suggest `(position 2 → 3)` or `after ImagePager`, and report only the minimal moved set (LIS) where possible. Cross-parent moves should say `from Stack to List[attributes]`.
- N3. Added/removed lines do not name the parent in words; the path suffix is all there is (`added Stack/List[attributes]/AttributeRow[Pets]`). Spec goal reads "Added HostCard under Attributes". Consider `added AttributeRow[Pets] in Stack/List[attributes]`.
- N4. Noise on variant change and swaps: `Button.primary` to `.secondary` also emits `prop changed ... .tone (primary → secondary)` because the variant sets `tone`. Swap `Text.title` to `Label` emits four extra lines (`variant`, `icon`, `style`, `tone`, with `null → none`). Suppress prop changes explained by variant/default resolution, or fold them under the parent change.
- N5. Inherited states duplicate: adding `state busy` to `ListingDetail` also yields `ListingDetail.empty: state added busy` (and same for changed). Correct per resolved IR but doubles noise; mark as `(inherited)` or collapse.
- N6. Ambiguous identical lines: renaming a screen produced two identical `ListingList: navigation changed List/Stack (tap: go ListingDetail as push → ...)` lines. Labels cannot distinguish siblings with no text prop (`List/Stack`). JSON `path` is documented as non-unique; consider adding the element `id` (after-id) to the change record for MCP/Figma consumers, since the contract says the IR id is the identity.
- N7. Renamed screen reports remove + add plus nav changes elsewhere; no rename detection. Acceptable for MVP; mention in README.
- N8. Output order is `localeCompare` on label path, not document order: `R0b, R1000b, ...`, and `AttributeRow[Area]` before `[Bedrooms]`. Deterministic but a designer expects top-to-bottom screen order. Sort by after-order (fallback before-order) within a screen.
- N9. `prop-changed` before/after uses `null` for absent in JSON, indistinguishable from a literal none-like value; documented, fine, but `{"kind":"none"}` also exists, so `null → none` lines read oddly (N4).
- N10. Composed (non-native) component instances were not probed: `fixtures/listing` DS is all `native`. The 25 worker fixtures also appear to use native components only. Add one fixture with a composed component body edit (nested `Name[n]` ids and `children/` slot ids per spec section 8).
- N11. Tests: `state removed` for a screen with a variant subclass needs both files edited (my probe error, not a bug).

Designer verdict on text output: structure (one line per change, grouped by screen) is right and labels are good, but N1 and N4 make many lines hard to read. Fix B1 + N1 + N4 before shipping `dac diff`.

## Fixes

Codex, 2026-11-08. Implemented requested review follow-up in `a1e6898`:

- B1: added `token-added` / `token-removed` kinds; missing values render as `none`, never `undefined`.
- N1: human value renderer for quoted text, icons, token paths, enum values, hex colors (including sRGB conversion), dimensions, component references and bracketed lists. Text output now has fixture snapshots.
- N2: LIS selects the minimum sibling move set; text gives one-based positions or old/new readable parent paths. Parent matching handles renumbered path ids. Four-element rotation reports one move.
- N3: element additions/removals read `added AttributeRow[Pets] in List[attributes]`.
- N4: suppress variant/default-derived prop noise on variant changes (including expanded descendants), swapped component variant/property-set noise, and absent-to-none changes. Explicit instance/override changes remain visible.
- N5: inherited state changes carry `inheritedFrom` and read `(inherited from ListingDetail)`.
- N6: all records have `elementId` (null for non-element changes); matched elements whose ids changed also have `beforeElementId`.
- N8: element output follows resolved after-tree document order, falling back to before order for removals. States retain declaration order. Screens remain grouped by name.
- N10: composed-slot fixture edits a nested body element and asserts both nested component-body and `children/` IR ids.
- N7: README explicitly documents no screen/component rename detection. Updated JSON v1 contract covers new kinds/identity/inheritance fields, move payloads and ordering.

Verification: `pnpm test` (480 workspace tests; 325 compiler tests including 44 diff tests), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` passed. Compiler suite ran after each implementation step. There are now 33 compiled before/after fixture pairs. Original machine Node mismatch remains as noted above. Ready for lead review; no other agents started.
