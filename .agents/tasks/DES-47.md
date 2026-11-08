# DES-47: Figma mapping: exposed nested instances and value maps

Assignee: codex   Reviewer: claude
Branch: codex/DES-47   Worktree: ../design-to-code-codex-DES-47

## Goal
The real Rasoi library (see `.agents/tasks/DES-48-figma.json`) needs three things mapping v1 and the plugin can't express yet. Without them, exported instances show Figma's sample text or fail to switch variants.

1. **Exposed nested instances.** ConfirmDialog exposes nested AppButton instances "Cancel button" and "Confirm button" (their `Label#10:0`); PantryItemRow exposes "ExpiryChip" (`Label#10:19`); BillLineRow exposes "AmountText" (`Amount#124:3`, `Tone`). A DAC prop must be able to target a property on an exposed nested instance.
2. **Value maps.** Figma variant options are display strings ("Use soon", "Owed to you", "One person") while DAC enum values are identifiers (`useSoon`). Instance swap props need DAC icon names (`add`) mapped to component keys. Today `library.ts` passes the DAC value through unchanged.
3. **Boolean variant axes.** Many sets use `Selected=false|true`, `Back=false|true`. A DAC `Bool` prop mapped with `kind: "variant"` must produce `"true"`/`"false"`; today it throws "Invalid variant prop".

## Mapping v1 additions (keep `version: "1"`; both fields optional and additive)
```json
"props": {
  "confirmLabel": { "name": "Label#10:0", "kind": "text", "path": "Confirm button" },
  "freshness":    { "name": "Freshness", "kind": "variant", "values": { "useSoon": "Use soon" } },
  "icon":         { "name": "Icon#124:99", "kind": "instance swap", "values": { "add": "2ccf…" } },
  "selected":     { "name": "Selected", "kind": "variant" }
}
```
- `path`: the layer name of an exposed nested instance inside the component. `name` is then a property of that nested instance. Exactly one exposed instance with that name must exist at export, else the element fails with a clear reason (existing placeholder/error flow).
- `values`: allowed only on `variant` and `instance swap` props (DAC052 otherwise). Maps a DAC value to a Figma variant option or a component key. A value not in the map passes through unchanged (keeps current behaviour).
- Bool values on `variant` props become `"true"`/`"false"` unless `values` maps them.

## Allowed files
- packages/compiler/src/figma/** (schema, validation, README, tests)
- packages/figma-plugin/src/** (library.ts instance creation, fidelity/forecast logic and their tests; sample bundle only if a test needs regenerating)
- wherever the DES-40 fidelity forecast lives if outside those folders: list it in the handoff
- .agents/handoff/DES-47.md

Do not touch fixtures/ or examples/ (another worker is creating examples/rasoi).

## Acceptance criteria
- [ ] Schema accepts `path` and `values`; DAC052 for `values` on text/boolean props, empty `path`, empty map keys/values
- [ ] Plugin sets nested properties via `instance.exposedInstances` (match by layer name) after the main instance's properties; supports text, boolean, instance swap and variant kinds on the nested instance; mock-Figma tests cover found, missing and ambiguous exposed instances
- [ ] Variant and instance swap props apply `values`; icon/asset DAC values work with instance swap through the map; Bool → "true"/"false" for variant props; tests for each
- [ ] Fidelity forecast and run report treat mapped nested and value-mapped props as covered, and report a missing exposed instance as a property gap (not a blocking reason)
- [ ] Mapping README documents both fields with the Rasoi examples above
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit, write .agents/handoff/DES-47.md, report with `hc send`, and stop.
