# design-to-code

A small, readable design language that is the source of truth for product design. Designers and AI write screens using only the team's design system; the compiler turns them into a live preview, Figma frames and, later, code.

```
screen ListingDetail
  targets: [ios/iphone-15, android/compact]

  NavBar
    title: "Listing"
    leading: back

  Button.primary
    label: "Contact owner"
    on tap: go ContactSheet as sheet
```

Status: planning done, building Phase 0. See `docs/plan.md`.

- `AGENTS.md`: how humans and agents work on this repo
- `docs/plan.md`: product and build plan
- `docs/context.md`: how the design was reached
- `docs/decisions/`: settled decisions
- `docs/handoff.md`: current state and next work
