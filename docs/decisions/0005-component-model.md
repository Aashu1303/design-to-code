# 0005: Variants, native components, slots, screen-variant trees

- Status: accepted
- Date: 2026-11-02
- Decided by: Aashutosh (item 4); lead and Codex agreed on items 1, 2, 3, 5 (RFC 0002)

## Decision

1. **Variants** are named bundles of prop defaults: `variant name` blocks inside a component, after `props`. A variant may not add props or replace the root. Precedence: base defaults, then variant defaults, then explicit instance properties. A bare reference such as `EmptyState.noListings` is valid only if the component plus the variant's defaults satisfy every required prop. Reject unknown or duplicate props, duplicate variant names, and variants of variants.
2. **Native components**: `component Name native` has props and variants only, no root element. The renderer, preview and Figma export supply the visual. An unsupported native component fails clearly. For v0.1, `extends` of a native base inherits native identity and may only specialise props and defaults.
   Amendment: native components may declare parts; see [decision 0007](0007-actions-on-native-component-parts.md).
3. **Slots**: a component may declare one slot prop, `children: Slot` or `children: Slot<Type>`. Children written under an instance fill it, in order. Reject children on components without a slot, and typed-slot mismatches. A composed component projects its slot at exactly one explicit point. The spec must define the grammar for `Slot<Type>` and the `children` projection.
4. **Screen variants** are either override groups or a complete replacement element tree, never a mix. Inherited states are validated against the replacement tree. **No `hidden` or visibility property** (decision 0002 stands).
5. **Omit an element when a prop is `none`**: rejected. It is a condition on a value (decision 0002). Use composition or one-level `extends`.

## Why

The DES-7 sample design system could not be written without these. Each choice keeps the language free of logic: a variant is a fixed set of values chosen by name, a slot is static composition, and a replacement tree is a concrete alternative with no predicate.

## Consequences

- Amends 0003 rule 7: components now have `variant` blocks, `native`, and a `Slot` prop type.
- `docs/spec.md` and `fixtures/listing/` must be revised to match (DES-9).
- The DES-6 error catalog needs codes for the new rules.
- Repetition in screen variants is accepted as the cost of keeping 0002 intact.
