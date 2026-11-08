# 0007: Actions on parts of a native component

- Status: accepted
- Date: 2026-11-09
- Decided by: lead, from RFC 0003 (Claude and Codex both recommend option A); the human asked for the work to proceed

## Decision

1. **A native component may declare `parts`**: a fixed list of identifiers after its props and variants, naming tappable regions of the library component (`AppBottomBar`: `pantry`, `bills`, `balances`; `ConfirmDialog`: `cancel`, `confirm`). Only native components have parts; composed components already have real child elements. `extends` inherits parts and cannot add or remove them.
2. **An instance attaches actions with `on <trigger> <part>: <action>`.** Triggers and actions are exactly those of spec section 6. Part actions are independent of props: `selected: bills` implies nothing about `on tap bills`.
3. **Initial validation is strict:** undeclared part, part on a component without parts, duplicate part declaration and duplicate `(trigger, part)` are errors; an element may not mix a bare action and part actions for the same trigger. State overrides replace interactions by `(trigger, part)`.
4. **`go` always pushes.** Tab-switch (replace) semantics are out of scope and need their own RFC.
5. **Mapping:** `figma.json` gains per-component `parts`, each an exact component-relative layer path resolved uniquely in the final instance (no fuzzy name search). The export attaches the reaction to that layer, never detaches the instance, cleans up DAC-owned part reactions that disappear, and reports unresolved targets as interaction gaps instead of moving them to the root.
6. **Preview:** without Figma images, a placeholder shows one labelled button per declared part; with images (DES-24), bounds come from the cache per rendered variant, with labelled fallbacks when missing.

## Amends

- 0005 item 2: native components declare props, variants **and parts**.
- 0006 item 1: a native declaration carries props, variants and parts; the visual still comes only from Figma.
- 0002 is unchanged: parts are static addresses, not behaviour.

## Consequences

Spec sections 3, 6, 7 and 10 (EBNF), compiler, IR (interaction `part`, component `parts`, explicit IR version bump), formatter, LSP, diff identity `(element id, trigger, part)`, MCP DS description, mapping schema, Figma plugin reactions and preview all change. Rasoi `AppBottomBar` and `ConfirmDialog` are the acceptance fixtures. Implementation waits for DES-49 (same compiler and spec files).
