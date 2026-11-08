# Rasoi

A complete dac project for Rasoi, an Android household app (pantry, shared grocery bills, balances). Its design system is the published Figma library [Rasoi Design System](https://www.figma.com/design/TnocRiVXA4gxu4qtu8dQlL/Rasoi-Design-System).

- `ds/components/`: the 22 library components, all `native` (decision 0006).
- `ds/figma.json`: [mapping v1](../../packages/compiler/src/figma/README.md) with the published component keys.
- `ds/tokens/`: colour (light and dark), spacing, radius and typography from the library's variables and text styles.
- `screens/`: Pantry (and `Pantry.empty`), PantryItem sheet, Bills, BillDetail, DeleteBill modal, Balances. All target `android/compact`.

From the repo root:

```
pnpm exec dac check examples/rasoi
pnpm exec dac preview examples/rasoi
pnpm exec dac export figma examples/rasoi -o rasoi.bundle.json
```

Import the bundle with the Figma plugin in a file that has the Rasoi library enabled.

## Known limitations

- **Bottom bar navigation.** `AppBottomBar` is a native component: its items have no per-item actions, so Pantry, Bills and Balances are separate preview entry points with no authored route between them. The bar only selects which item looks active. Fixing this needs nested control actions in the language, which is a decision-level change (an RFC), not a Rasoi workaround.
- **Fill height.** Screen roots and scrolling lists use `height: fill` so bottom bars sit at the viewport bottom and long lists scroll in a bounded region.
- **Option and icon values.** The DS format has no enum or icon registry yet, so a Figma value map can only list values the DS itself uses. AppButton exports `Enabled` and the `Icon/Add` swap only; `disabled`, `loading` and the other 11 icons need that registry before they export correctly.
