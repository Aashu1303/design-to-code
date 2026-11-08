# DES-27 + DES-25: Preview state picker and device frames

Linear: https://linear.app/design-to-code/issue/DES-27 and https://linear.app/design-to-code/issue/DES-25
Assignee: copilot   Reviewer: claude
Branch: copilot/DES-27   Worktree: ../design-to-code-copilot-DES-27

## Goal
Make the preview easy to explore: jump to any state or screen variant from a picker, and see a screen inside realistic device frames, one device at a time or all of a screen's targets side by side.

## Read first
- AGENTS.md (rule 4: preview reads IR only)
- docs/spec.md sections 3.3 (screen variants), 6-7 (states), profiles
- apps/preview/ (App.tsx, Render.tsx, selection.ts URL hash, Nav.test.tsx) and .agents/handoff/DES-26.md, DES-28.md
- packages/compiler/src/ir/README.md (`applyState`, profiles with viewport, density, safe areas)

## Allowed files
- apps/preview/**
- .agents/handoff/DES-27.md

Do not edit packages/** or fixtures/** (other agents run in parallel).

## Acceptance criteria
- [ ] State picker for the current screen: `default`, every `state` block (incl. inherited ones on screen variants) and every screen variant (`ListingDetail.empty`); picking one updates the URL hash and works with the existing prototype navigation (DES-26)
- [ ] Device frame per profile: viewport size, safe-area insets drawn (status bar / home indicator areas), rounded corners for phones, a plain browser frame for web; content respects safe areas
- [ ] Device switcher limited to the screen's `targets`; an "All devices" view shows every target side by side at a sensible zoom, each independently scrollable, all in the same state/theme
- [ ] Selection (state, device or all, zoom) persists in the URL hash; bad hashes never crash
- [ ] Tests (React Testing Library): every declared state reachable from the picker on the listing fixtures, ListingDetail renders on all 3 profiles with safe-area padding, side-by-side view, hash persistence
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit after each step, write .agents/handoff/DES-27.md, report with `hc send`, and stop.
