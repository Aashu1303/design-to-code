# 0002: No logic in the language, permanently

- Status: accepted
- Date: 2026-11-01
- Decided by: Aashutosh, agreed with Claude

## Decision

No loops, conditionals, variables, expressions or data binding. Ever.

Allowed interactions only move between screens and states: `on tap` / `on longpress` with `go <Screen>`, `go <Screen> as sheet|modal`, `back`, `state <name>`; plus scroll direction and snapping.

## Why

Logic, especially data binding (`listing.attributes`), turns this into SwiftUI or Compose. A design is concrete: specific rows with realistic content, each customisable.

## How variable content is still described

- Repeated items are explicit instances, kept short by component defaults.
- Layout rules: `overflow: scroll`, `empty: EmptyState.<name>`.
- Named states: `state saved` blocks, or `screen ListingDetail.empty extends ListingDetail`.

## Consequences

Any feature request that needs a loop or a condition is out of scope, however reasonable it sounds. Changing this requires a new decision from the human.
