# DES-48: Rasoi project from the published Figma library

Assignee: claude   Reviewer: codex
Branch: claude/DES-48   Worktree: ../design-to-code-claude-DES-48

## Goal
The human's real design system, **Rasoi** (an Android household app: pantry, shared grocery bills, balances), is now a published Figma library. Create `examples/rasoi/`, a complete dac project that uses it, so the human can see their own components in the preview and export real screens to Figma. Everything you need from Figma is in `.agents/tasks/DES-48-figma.json` (component keys, exact property names, variant options, icons, colours light/dark, spacing, radius, text styles). You do not need Figma access. Use `fixtures/listing/` as the model for project layout and file formats; read `docs/spec.md`, `docs/decisions/0006-*.md` and `packages/compiler/src/figma/README.md` first.

## Allowed files
- examples/rasoi/** (new)
- packages/cli/src/rasoi.test.ts (new)
- .agents/handoff/DES-48.md

## What to build
1. **Components** `examples/rasoi/ds/components/*.dac`: all 22 components as `native`, same names as Figma (`AppButton`, `PantryItemRow`, …), `use rasoi-ds@1.0`.
   - Pick the axis that means "kind" as DAC variants (AppButton `Variant` → `AppButton.primary|secondary|text|destructive`; AppText `Style` → `AppText.display|title|body|label|caption`; NoticeBanner/AmountText `Tone`; ExpiryChip/PantryItemRow `Freshness`; ApprovalBanner/StateViews/AppTextField `State`). Other variant axes become props: `false|true` axes → `Bool` props (`selected`, `back`, `tagged`, `removable`, `atMinimum`, `destructive`, `bars`), multi-option axes → enum props (`state: ButtonState = enabled`).
   - TEXT properties → `Text` props (camelCase: `splitSummary`, `supportingText`); BOOLEAN → `Bool`; Icon swap → `icon: Icon`; SLOT → `children: Slot` (AppCard, AppBottomSheet, AppScaffold).
   - Also declare props for the exposed nested values: PantryItemRow `expiryLabel`, BillLineRow `amount` (+ `tone` if useful), ConfirmDialog `confirmLabel`, `cancelLabel`.
   - Required vs default: a prop is required only when a screen must always set it (titles, names); otherwise default to the Figma default text or value.
2. **Mapping** `examples/rasoi/ds/figma.json` (v1): real keys; variants map to exact Figma strings (`"Freshness": "Use soon"`); props use exact names including `#id` suffixes; `slot: "Content"` on the three slot components. **Leave out** the four nested-instance props and do not add `values`/`path` fields: DES-47 adds that format in parallel; the lead adds those entries after both merge. List what you left out in the handoff.
3. **Tokens** `examples/rasoi/ds/tokens/`: colour (light + dark, same file convention as listing), spacing (all 8), radius, typography (6 text styles). Check which token categories the compiler accepts; skip unsupported ones (size, elevation) and note them.
4. **Screens** `examples/rasoi/screens/`, `targets: [android/compact]`, realistic Indian household content like the Figma defaults (Amul milk, Zepto invoice, ₹ amounts). Roughly:
   - `Pantry`: AppTopBar "Pantry", NoticeBanner, list of PantryItemRow (mixed freshness), AppBottomBar selected pantry; `state empty` using StateViews.empty; tapping a row → `go PantryItem as sheet`
   - `PantryItem` (sheet): AppBottomSheet "Move to" with ChoiceChips (Fridge selected, Freezer, Shelf), QuantityStepper, AppButton.primary "Save" → `back`
   - `Bills`: list of bills in AppCard, AppBottomBar selected bills, row → `go BillDetail`
   - `BillDetail`: AppTopBar back, ApprovalBanner, BillLineRows (one tagged), SplitSelector, FileRow, AppButton.primary "Approve split" → `state approved`; AppButton.destructive "Delete bill" → `go DeleteBill as modal`
   - `DeleteBill` (modal): ConfirmDialog
   - `Balances`: MemberAvatar/AmountText rows with owedToYou / youOwe
   Screens use layout primitives with spacing tokens: root `Stack` with `padding` = screenPadding-equivalent and consistent gaps, like `fixtures/listing/screens`. Use AppTopBar/AppBottomBar directly in the root Stack rather than AppScaffold unless AppScaffold works cleanly.
5. `examples/rasoi/README.md`: what this is, the Figma file link (in the JSON's `source`), how to run `dac check|preview|export figma` on it.
6. `packages/cli/src/rasoi.test.ts`: `dac check examples/rasoi` reports 0 errors and 0 warnings; `dac fmt --check` is clean; `dac export figma` builds a bundle where every component has a real (non-placeholder) key.

## Acceptance criteria
- [ ] 22 components, mapping, tokens and 6 screens compile with 0 errors, 0 warnings
- [ ] `pnpm exec dac preview examples/rasoi` starts and renders every screen (state the result; include any rendering problems you saw in the handoff)
- [ ] Every Figma TEXT/BOOLEAN/VARIANT/INSTANCE_SWAP/SLOT property is either mapped or listed in the handoff with a reason
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit, write .agents/handoff/DES-48.md, report with `hc send`, and stop.
