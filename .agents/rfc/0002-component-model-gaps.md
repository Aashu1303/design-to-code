# RFC 0002: Component model gaps (variants, native components, slots, empty variants)

Status: decided (items 1,2,3,5 agreed; item 4 = Option B by Aashutosh, 2026-11-02). Recorded in docs/decisions/0005-component-model.md.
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

## Position (codex)

Recommendation: agree with items 1 and 2, agree with the slot model in item 3 subject to the syntax and validation rules below, choose **Option B** for item 4, and agree with rejecting implicit omission in item 5. These are proposals for the lead to resolve, not changes to the accepted decisions or spec.

### 1. Variants — agree

Named bundles of defaults are enough for the fixture uses of `Button.primary`, `Button.ghost`, `Text.title/body/caption` and `EmptyState.noAttributes/noListings`. Keeping the root fixed preserves composition and shallow inheritance under decision 0003 rule 7; selecting literal defaults by a name introduces no condition, expression or binding under decision 0002. Keep dotted instance/reference syntax and named, indented property lines (0003 rules 1–6).

Specify precedence as base defaults → variant defaults → explicit instance properties. Validate variant values against existing prop types; reject unknown/duplicate props, duplicate variant names and variant inheritance. A bare component reference is valid only when the selected component plus defaults satisfies every required prop. Thus defaults for **both** `title` and `body` make the fixtures' `empty: EmptyState.noAttributes` and `empty: EmptyState.noListings` valid; declaring those variant names alone does not. The existing comment placeholders still need real declarations after resolution. This does not resolve the separate type/token vocabulary gaps in NOTES 5, 6 and 19.

### 2. Native components — agree

The props-only declarations of `Text`, `Label`, `Button`, `IconButton`, `NavBar`, `ImagePager` and `Sheet` demonstrate the need. `native` should be an explicit DS declaration capability, not permission for a screen to introduce arbitrary renderer elements. All consumers must resolve the same registered DS component identity through the IR; an unsupported native component must produce a clear failure rather than silently disappear.

This adds no language logic (0002) and retains the typed component/instance model (0003 rule 7). Extend the header grammar explicitly and reject a root body on a native declaration. State how `extends` interacts with native bases; for v0.1 I recommend inheriting native identity, allowing prop/default specialization only, and forbidding native/composed conversion. Keep the one-level inheritance limit.

### 3. Slots — agree with the model; require explicit syntax rules

One optional, ordered child sequence is sufficient: `NavBar` needs an `IconButton` slot and `Sheet` needs an unrestricted slot accepting the fixture's `Stack`. Validate supplied children against the declaration, reject children on components without a slot, and reject a property assignment to `children` as well as nested children on the same instance. An empty slot should mean an empty sequence; it needs no condition. A composed component should have exactly one explicit projection point, preserving child order and instance-prefixed ids without duplication.

Static composition is compatible with 0002 and preferred by 0003 rule 7. However, `Slot<IconButton>` introduces punctuation absent from spec 2.6, and a bare lowercase `children` projection is neither an element nor a named property under 0003 rules 2–4. The resolution must explicitly define these grammar extensions and the narrow projection exception; do not quietly interpret arbitrary lowercase names as elements or generalize the type syntax into expressions. Typed slots should check the named component and its variants; define subtype acceptance before allowing it. No fixture currently exercises composed slot projection, so the native fixture examples alone do not settle that syntax.

### 4. Empty/swapped screen content — choose Option B

Disagree with Option A. Spec section 9 explicitly excludes visibility flags as conditionals under decision 0002. Although literal visibility is arguably a static visual property, calling it static does not resolve that existing boundary; adopting universal `hidden`, especially in states, requires an explicit human-approved reconsideration of 0002. It also introduces hidden content and visibility semantics into every consumer where concrete trees already suffice.

Option B describes a concrete alternative tree, with no predicate, data-dependent omission or new action, consistent with 0002's named screen variants. It follows the shallow replacement model of component `extends` under 0003 rule 7. Define a variant body as **either** override groups **or** a complete replacement element tree, never a mixture. Inherit targets and retain the base id prefix; validate inherited states against the replacement tree so removed ids cannot leave dangling overrides.

For `ListingDetail.empty`, copy the concrete screen tree but leave the `attributes` List without its three `AttributeRow` children. Its existing `empty: EmptyState.noAttributes` then uses the layout fallback already allowed by 0002, once item 1 supplies required copy. Preserve the `save` id so the inherited `saved` state remains valid. The current `divider: false` override cannot produce an empty list. Repetition is a real maintenance cost, but this small fixture is preferable to changing the permanent no-logic boundary. Keep states property-only; this proposal grants tree replacement to screen variants only.

### 5. Implicit omission — agree with rejection

Omitting an element because a referenced prop equals `none` is a condition on a value, conflicting with 0002. An optional prop must not silently change the element tree. `AttributeRow.badge` is currently unused even where the Area row passes `badge: "New"`; rejecting omission leaves that fixture gap unresolved, rather than making the badge work automatically. Use an explicitly authored component with a badge body (composition or one-level `extends`) where needed, or reconsider the badge requirement separately. Item 1's variants only change defaults and therefore cannot add the missing badge element. This retains 0003's named props and shallow model without relying on `hidden` as an escape hatch.
