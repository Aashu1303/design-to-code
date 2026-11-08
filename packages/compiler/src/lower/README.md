# Lowering

`compile(files)` is a pure project-level operation: it sorts files by path, parses each source, resolves declarations, then builds IR arrays in source order within each declaration kind. Reordering the caller's file list does not change project or symbol output.

## Validation order

The lowerer follows the phases in spec §11: parse, resolve design-system selection and declarations/inheritance, check nested elements and their properties/slots, check ids, resolve state and screen-variant overrides/actions, then validate the emitted IR. A phase error suppresses later lowering phases. Parser and declaration phases may report independent errors from the same input; downstream errors caused by an unresolved name are skipped.

Some element diagnostics are emitted per source use. For example, one component declaration with an unknown property used in three screens reports that invalid property at each use, because each instance must be repaired. This matches the parser's source-local ranges and keeps diagnostics actionable at every occurrence.

`DAC047` is only a final defensive diagnostic for an unexpected internal lowering or IR-validation failure. It should not be used for a recoverable language mistake; those have dedicated catalog codes. The public `compile()` boundary catches unexpected exceptions and returns a diagnostic.

## Current symbol-index limits

- Bare names are indexed as token uses before DES-17 knows the token/type catalog, so enum and keyword values such as `fill` may appear as token references.
- DTCG token declarations are found by leaf name; equal leaf names in different categories can collide until DES-17 supplies canonical token paths.
- Explicit ids inside component templates are indexed, but the current flat symbol entry has no component owner field. Rename tooling must not treat these component-local pins as screen ids.

## IR decisions

The IR retains a declared `children: Slot` prop with its effective `none`/default value even when projected child elements are materialized separately. See the IR README. Pinned screen elements use `Screen:pin`; path-generated siblings use their 1-based ordinal among same-type siblings, including pinned siblings.
