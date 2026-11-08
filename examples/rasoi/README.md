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
