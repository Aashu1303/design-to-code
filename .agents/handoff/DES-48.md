# DES-48 handoff: Rasoi project

Branch `claude/DES-48`. Added `examples/rasoi/` (22 native components, `ds/figma.json`, tokens, `android/compact` profile, 7 screen files, README) and `packages/cli/src/rasoi.test.ts` (check 0/0, `fmt --check`, export with 22 real 40-hex keys). Full `pnpm test`, `lint`, `typecheck`, `format:check` pass. `dac check examples/rasoi`: 0 errors, 0 warnings. `dac export figma`: 61/61 library instances, 0 placeholders, forecast 100%.

## Deviations from the brief
1. **`state` is a reserved word**, so no prop can be named `state`. Axis props are `status` (AppButton `status: ButtonState`, AppTextField, ApprovalBanner, StateViews).
2. **A variant block must override a prop**, so every "kind" axis also needs a mirror prop: `kind` (AppButton, `ButtonKind`), `style` (AppText), `freshness`, `tone`, `status`, `cardKind` (AppCard). These mirror props are intentionally **not** mapped (the variant mapping carries the Figma value; mapping both lets the prop's lowercase value override the variant's Figma string). The fidelity report lists them as "props without Figma mappings"; that is noise.
3. **`Pantry` empty state is a screen variant `Pantry.empty`** (replacement tree with `StateViews.empty`), not `state empty`: states cannot add or remove elements (spec 3.3). It is not reachable by tap; use the preview picker.
4. AppCard Kind became variants `static|clickable` (brief did not specify an axis). MemberAvatar `size`, SplitSelector `selected: SplitMode`, AppBottomBar `selected: Destination`, ConfirmDialog `destructive` default true, MemberAvatar default `medium`: my choices where Figma defaults are not in the JSON.
5. `figma.json` has no `source` key (schema is strict, DAC052). The file link lives in the README.
6. Enum types (`ButtonState`, `Destination`, ...) are not declared anywhere; the compiler accepts any value for them. Nothing validates `selected: bills`.

## Mapping: what is mapped, what is left out
- Mapped: every TEXT, BOOLEAN and INSTANCE_SWAP (AppButton `Icon#124:99`) property; every VARIANT axis (as DAC variants or as `kind: variant` props); slots on AppCard, AppBottomSheet, AppScaffold (`slot: "Content"`). Slot properties themselves are not props (the slot is `children`).
- **Left out per brief (DES-47):** nested-instance props. PantryItemRow `expiryLabel` (ExpiryChip `Label#10:19`), BillLineRow `amount` and `tone` (AmountText `Amount#124:3`, `Tone`), ConfirmDialog `confirmLabel` and `cancelLabel` (Cancel/Confirm button `Label#10:0`). Props are declared and used in screens; only the mapping is missing. PantryItemRow's `freshness` (nested ExpiryChip) rides on the PantryItemRow variant axis.
- **Needs DES-47 value maps:** every `kind: variant` prop whose DAC value is not the Figma string verbatim: Bool props (`selected`, `back`, `tagged`, `removable`, `atMinimum`, `destructive`, `bars`; the plugin's `variantValues` throws "Invalid variant prop" on a bool value) and enum props (AppButton `status`: `enabled` vs `Enabled`; MemberAvatar `size`; SplitSelector `selected`: `onePerson` vs `One person`; AppBottomBar `selected`: `bills` vs `Bills`). Real instance export of these will fail until the lead adds the value maps.
- Unmapped on purpose: AppButton `kind`, AppText `style`, etc. (see deviation 2). `ApprovalBanner status` changed by `state approved` in BillDetail is therefore not reflected in a Figma export of that state until value maps or a variant-aware state path exist.
- Not mapped (not in the DS format): Figma `single` flag on AppBottomSheet; StateViews' "Action button" (unverified).

## Tokens
Written: colour light (`color.json`) and dark (`color.dark.json`) for all 21 colours, spacing (8, incl. `screenPadding`), radius (4, `pill` = 999), typography (6, incl. `numeric`). Skipped: `size` (`minTouchTarget`; category exists but nothing uses it) and `elevation` (no category). Typography `lineHeight` is a ratio (px / size, rounded to 2 places: label 1.43, caption 1.33), `letterSpacing` 0; `numeric`'s tabular figures note is dropped. Compiler has no `TextStyle` consumer outside AppText.

## Preview
`pnpm exec dac preview --port 5199 examples/rasoi` starts and serves HTTP 200. I did **not** open it in a browser, so I cannot confirm each screen renders visually (native components are placeholders per decision 0006, and the preview reads IR with no Figma renders yet). Worth a human look, especially sheet and modal overlays and `Pantry.empty`.

## Verify
```
pnpm exec dac check examples/rasoi
pnpm exec dac fmt --check examples/rasoi
pnpm exec vitest run packages/cli/src/rasoi.test.ts
```

## Review
Codex cross-review, 2026-11-09. **Verdict: changes required.** Reviewed `git diff main...HEAD`; no code modified.

### Blocking

- `examples/rasoi/ds/figma.json:41` — Axis props are mapped without converting DAC values to exact Figma strings. For example `enabled` is not `Enabled`, `medium` is not `Medium`, and bool `back`/`selected` values are rejected outright by `variantValues` (`packages/figma-plugin/src/library.ts:119`). This affects buttons, avatars, bottom bars, split selectors and every boolean variant axis. Reproduced `Invalid variant prop back` and `Invalid variant prop selected` using the exported IR and `prepareLibrary` with a synthetic import API. **Fix:** complete the documented DES-47 integration with explicit value maps for every such axis before declaring the example export-ready; verify instance creation against variants derived from the supplied Figma JSON. This is a known integration dependency, not a request to add unsupported mapping fields on this branch.
- `examples/rasoi/ds/components/AppButton.dac:9` — `icon: Icon = add` lowers to an IR asset, but the mapped instance-swap importer accepts only published-key strings or mapped component references. Consequently every AppButton fails with `Invalid instance swap prop icon`, even with `showIcon: false` and after fixing its State mapping. Reproduced with `prepareLibrary` and the exported IR; the synthetic component exposed the exact supplied property names. **Fix:** arrange supported icon-asset resolution to the supplied published Icon/Add key (and the other icon keys), or use a supported mapped reference representation coordinated with the compiler/exporter. Merely adding axis value maps does not fix this failure.
- `examples/rasoi/screens/BillDetail.dac:59` — The approved state sets the unmapped mirror prop `status`, while the element remains `ApprovalBanner.pending`. Its Figma mapping therefore still selects `State: Pending` alongside the new “3 of 3 approved” message. **Fix:** after DES-47, map `ApprovalBanner.status` to `State` with all three exact values, so both the default and overridden state select the correct variant; verify the exported approved state.
- `examples/rasoi/screens/BillDetail.dac:13` — `back: true` selects a visual variant but supplies no navigation action. Native components have no DAC body to supply one, so the BillDetail screen has no authored route back to Bills. **Fix:** add `on tap: back` to the top bar (or an explicit supported back control), and verify the Bills → BillDetail → Bills path.

### Non-blocking

- `packages/cli/src/rasoi.test.ts:38` — The test satisfies the narrow bundle contract, but any 40-hex placeholder passes and it never creates library instances, so it cannot detect the blockers above. **Fix:** compare keys with the supplied Figma source and add an importer-level regression using independently specified Figma property/variant definitions, rather than deriving accepted values from the mapping under test.
- `examples/rasoi/screens/Pantry.dac:49` — The bottom bars only select an appearance; there are no authored actions between Pantry, Bills and Balances. These remain separate picker entry points. **Fix:** add explicit destination controls/actions supported by the current native-component model, or clearly document the navigation limitation pending nested control actions.
- `examples/rasoi/screens/Balances.dac:6` — Root stacks and scrolling lists retain default hug height. Bottom bars follow content rather than sitting at the viewport bottom, and lists have no bounded fill region for longer content. **Fix:** use fill-height roots and bounded fill lists where appropriate, then check the 360×800 layout visually.
- `.agents/handoff/DES-48.md:24` — Serving HTTP 200 does not establish the brief's requirement that every screen renders. Browser visual verification remains unperformed in this review as well. **Fix:** inspect all seven screen entries, the approved state, sheet and modal, and record concrete rendering results before marking that acceptance criterion complete.

### Verified

- All 22 native declarations and component keys match the supplied Figma JSON. Every mapped top-level property name (including `#id` suffixes), property kind, static variant string and Content slot agrees with the source; every top-level Figma property is covered by a prop, variant axis or slot. The requested nested-instance omissions and the unverified StateViews action are explicitly recorded above and are not additional findings.
- All 21 light/dark colour hex values, eight spacing values and four radii match. All six typography families, weights and sizes match; label/caption line heights use the documented rounded ratios (20.02/15.96px rather than exactly 20/16px). Size/elevation omissions are documented.
- Screens use DS components/layout primitives, token spacing, realistic household names, invoices and rupee amounts. Row → sheet, bill → detail, approve → state, delete → modal, Save → back and modal → back actions resolve. The Pantry replacement-tree empty variant is a reasonable documented adaptation of the language restriction.
- Passed: `pnpm exec dac check examples/rasoi` (0 errors, 0 warnings in 36 files), `pnpm exec dac fmt --check examples/rasoi`, targeted Rasoi test (3/3), full `pnpm test`, `pnpm lint`, `pnpm typecheck`, and `pnpm format:check`.
- `dac export figma` successfully builds the bundle and reports a mapping-only forecast of 61 instances / 0 placeholders. This is not evidence that real Figma imports succeed; the importer failures above remain. No live Figma or browser rendering was verified.

## Fixes (round 1)

Done now (independent of DES-47):

- **Blocking 4, BillDetail back route.** `AppTopBar` (`back: true`) now has `on tap: back`. Bills → BillDetail (`go BillDetail`) → back returns to Bills; check passes with 0 errors.
- **Non-blocking 2, bottom bar navigation.** Not fixed, documented. `AppBottomBar` is native, so its items have no per-item actions; no syntax invented. Limitation recorded in `examples/rasoi/README.md` ("Known limitations"). Needs nested control actions in the language (RFC) to fix.
- **Non-blocking 3, fill height.** `height: fill` on the root `Stack` of Pantry, Pantry.empty, Bills, BillDetail, Balances (spec §5: `width`/`height` accept `fill|hug|token`) and on the scrolling `List` in Pantry, Bills, BillDetail, Balances, so bottom bars sit at the viewport bottom and lists scroll in a bounded region. Not visually checked in a browser (no browser available to this worker).
- **Non-blocking 1 (part), test keys.** `rasoi.test.ts` now `toEqual`s `bundle.figmaKeys` against 22 hard-coded keys copied from `DES-48-figma.json`; the test does not read `.agents`.

Deferred until DES-47 merges (lead will hand over): Blocking 1 (value maps), 2 (icon assets), 3 (ApprovalBanner `status` → `State` mapping); the importer-level regression test from Non-blocking 1; browser rendering check (Non-blocking 4).

Verified: `dac check examples/rasoi` 0 errors, 0 warnings; `dac fmt --check` clean; `pnpm test`, `lint`, `typecheck`, `format:check` pass.

## Fixes (round 2)

Rebased on main (DES-47 merged). Blocking 1-3 fixed in `examples/rasoi/ds/figma.json`; `dac check` 0/0, `fmt --check` clean.

- **Blocking 1, value maps.** `values` on AppButton `status` (`enabled`→`Enabled`), MemberAvatar `size`, SplitSelector `selected` (`onePerson`→`One person`, `byQuantity`→`By quantity`), AppBottomBar `selected`. Bool axes need no map (`true`/`false` match Figma). Value-map keys must be values the DS itself uses (defaults/variants), so I added DAC variants carrying every enum value to AppBottomBar (4), SplitSelector (3) and MemberAvatar (2), with matching Figma variant mappings.
- **Limitation:** AppButton `status` maps only `enabled`. `disabled`/`loading` are not valid keys (no DS default or variant uses them, DAC052), and a status variant would clash with the `kind` variants. Screens never use them; a screen setting `status: loading` would export an invalid Figma option until the DS gains a way to carry them.
- **Blocking 2, icon.** AppButton `icon` `values: { add: <Icon/Add key> }`. Only `add` is a valid key (the only icon asset the DS uses); the other 11 Icon/* keys are unmapped for the same reason.
- **Blocking 3, status.** `status` → `State` with values on ApprovalBanner, AppTextField and StateViews. Verified: BillDetail `state approved` exports `State=Approved` although the element is `ApprovalBanner.pending` (instance prop wins over variant default).
- **Nested props with `path`.** PantryItemRow `expiryLabel` → `ExpiryChip` `Label#10:19`; BillLineRow `amount` → `AmountText` `Amount#124:3` and `tone` → `AmountText` `Tone` (with values); ConfirmDialog `confirmLabel`/`cancelLabel` → `Confirm button`/`Cancel button` `Label#10:0`.
- **Regression:** `packages/figma-plugin/src/rasoi.test.ts`. Compiles `examples/rasoi`, builds a mock library from hard-coded Figma property names and options (not from `figma.json`), runs `buildFlow`. Asserts 0 fallbacks/placeholders, instance count matches, BillDetail approved → `State=Approved` and "3 of 3 approved", `Back=true`, `Selected=Equal/Pantry/Bills/Balances`, `State=Enabled`, Icon/Add swap, nested chip/amount/dialog labels set with no `dacGap`.

Not done: browser render check (no browser here). Verified: `pnpm test`, `lint`, `typecheck`, `format:check` pass.

## Re-review

Codex, 2026-11-09. **Verdict: approved with non-blocking follow-ups.** Reviewed `git diff main...HEAD`, the brief, supplied Figma JSON and both fix rounds. No code modified.

### Earlier findings

- **Blocking 1 resolved for the authored project:** value maps cover the enum values used by these screens; DES-47 converts Bool axes to the exact Figma strings `true`/`false`. MemberAvatar, SplitSelector and AppBottomBar declarations carry their mapped values. AppButton's additional state options remain the documented limitation below.
- **Blocking 2 resolved:** AppButton's default `add` asset maps to the exact published Icon/Add key; importer regression verifies the resulting node-id swap, including buttons with the icon hidden.
- **Blocking 3 resolved:** ApprovalBanner.status maps all three exact State values. The importer regression verifies Pending in the base BillDetail and Approved plus “3 of 3 approved” in its approved state.
- **Blocking 4 resolved:** `examples/rasoi/screens/BillDetail.dac:15` authors `on tap: back`; Bills still authors `go BillDetail`. This establishes the authored return route (no live interaction check claimed).
- **Non-blocking 1 resolved:** CLI test compares all 22 keys with independent literal keys. The importer regression is independent of `figma.json` for its acceptance oracle: although it compiles the mapping as input and calls `library(bundle)`, it immediately clears that helper's generated entries and replaces them with literal published keys, property names/types, variant options and exposed-layer definitions. Import callbacks use that same cleared/repopulated map. FakeSet validates combinations against those independent options. All literals agree with the supplied Figma JSON. This exercises the screen-used subset with synthetic fonts/layout/defaults, rather than proving live Figma behavior.
- **Non-blocking 2 addressed by the explicitly offered documentation alternative:** `examples/rasoi/README.md:22` explains separate top-level picker entry points and lack of nested destination actions.
- **Non-blocking 3 partially resolved:** Pantry, Bills, BillDetail and Balances have fill-height roots and bounded fill lists. Pantry.empty has only the root fix; see below. Visual placement remains unverified.
- **Non-blocking 4 remains open:** neither fix round adds browser rendering evidence; see below.

### Mapping verification

Independently checked all 22 component keys and slots, every static variant option, and all 51 prop mappings against `.agents/tasks/DES-48-figma.json`. All value-map outputs are exact supplied variant options or published icon keys. All five nested mappings agree with exposed-layer names and property names/types: ExpiryChip label, AmountText amount/tone, Confirm button label and Cancel button label. AmountText tone options agree with that component's supplied Tone axis. Bool axes correctly need no explicit value maps after DES-47. No mapping discrepancy found.

### Blocking

None for the current authored screens.

### Non-blocking

- `examples/rasoi/screens/Pantry.empty.dac:13` — The replacement tree gives its root `height: fill`, but StateViews and the bottom bar remain content-sized siblings without an expanding content region. The bar therefore still follows empty-state content instead of being pushed to the bottom. **Fix:** add a fill-height content region or supported expanding spacer before the bar, then verify at 360×800. This is the remaining part of earlier Non-blocking 3.
- `.agents/handoff/DES-48.md:82` — Browser verification remains unperformed. Importer tests and HTTP 200 do not meet the brief's visual-rendering criterion. **Fix:** inspect all seven screen entries, approved state, sheet and modal; record concrete results, including bounded scrolling and bottom-bar placement. Keep that acceptance criterion open until then.
- `examples/rasoi/ds/components/AppButton.dac:7` — Published Disabled/Loading states and icons other than Add remain unsupported by this example's maps, as disclosed in round 2. Current screens use only Enabled/Add, so their imports succeed. **Fix:** document the restriction in the example README; a later DS/compiler integration can make additional values expressible and add independent importer cases. Do not claim complete support for every published option.

### Verification

Passed `pnpm exec dac check examples/rasoi` (0 errors, 0 warnings, 36 files), `pnpm exec dac fmt --check examples/rasoi`, full `pnpm test` (921 tests, including all four new importer cases), `pnpm lint`, `pnpm typecheck`, and `pnpm format:check`. Environment caveat: pnpm is the pinned 12.16.1, but the only installed Homebrew Node is 26.12.0; `.nvmrc` requests 26.13.0. These results do not claim validation on the pinned Node version. No live Figma or browser visual verification performed.
