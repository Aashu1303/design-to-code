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
(pending, Codex)
