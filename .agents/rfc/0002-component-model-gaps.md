# RFC 0002: Component model gaps (variants, native components, slots, empty variants)

Status: open
Raised by: lead, from DES-7 fixtures (`fixtures/listing/NOTES.md` gaps 1, 2, 3, 8, 18) and spec Q6, Q7, Q11
Touches: decision 0003 rule 7 (component, variants, `extends`), decision 0002 (no logic)

## Problem

The DES-7 sample design system cannot be written in spec v0.1. Four things are missing:

1. No syntax to **declare variants** (`Button.primary`, `EmptyState.noListings`).
2. No **native components**. `Text`, `Button`, `NavBar` have no body made of `Stack/Row/List/Space`, but spec 3.2 requires a root.
3. No **slots**. `NavBar` takes an `IconButton` child, `Sheet` takes a `Stack`; a component cannot declare what children it accepts.
4. A **screen variant cannot remove or swap elements**, so `ListingDetail.empty` cannot hide the attribute rows and show an empty state.

Also: component references like `EmptyState.noListings` take no props (spec 4.1), yet `EmptyState` requires `title` and `body`.

## Proposal (lead)

### 1. Variants: named bundles of prop defaults

```
component Button native
  props
    label: Text
    tone: Tone = primary
  variant primary
    tone: primary
  variant ghost
    tone: ghost

component EmptyState
  props
    title: Text
    body: Text
  variant noListings
    title: "No listings yet"
    body: "Check back soon."
  Stack
    ...
```

- `variant name` blocks come after `props` and before the root element. Each lists `prop: value` lines that override defaults. A variant may not add props or replace the root (use `extends` for that).
- `Button.primary` is `Button` with the variant's defaults. It also fixes the "refs cannot supply required props" gap: a variant's values satisfy required props, so `EmptyState.noListings` needs no arguments.
- No logic: a variant is a fixed set of values, chosen by name in source.

### 2. Native components

`component Name native`: props and variants only, no root element. The renderer, Figma exporter and preview supply the visual. Fixes gap 2 and keeps rule 2 ("every element is a DS component") intact.

### 3. Slots

A component may declare one slot as a prop: `children: Slot` or `children: Slot<IconButton>` (only the named component types allowed). Children written under an instance fill the slot. One slot per component in v0.1; named slots are a later RFC. Inside a non-native component body, `children` is written where the slot content goes.

### 4. Empty and swapped content in screen variants

Option A (recommended): one new universal property `hidden: true|false`, settable on any element and in state/variant override groups. The base screen includes an `EmptyState` with `hidden: true`; `screen ListingDetail.empty extends ListingDetail` sets `attributes.hidden: true` and `emptyState.hidden: false`. A static visual property (like Figma layer visibility), not a condition.

Option B: a screen variant may supply an element tree that replaces the base tree (same rule as component `extends`). Simpler to read, but repeats the whole screen.

### 5. Out of scope here

NOTES 7 (omit an element when a prop is `none`) is conditional rendering. Lead recommends rejecting it; use variants or `hidden` instead. Not part of this RFC.

## Positions
Each model appends `## Position (<agent>)` with a recommendation and why. One round. If they agree, lead records the outcome in `docs/decisions/` (new 0005 plus an amendment note to 0003 rule 7). If not, ask the human.

## Position (claude)
Author of the proposal above; recommends it as written, with Option A for item 4.
