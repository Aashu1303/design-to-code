# DES-26: Preview prototype interactions: go, back, sheet, modal

Linear: https://linear.app/design-to-code/issue/DES-26
Assignee: opencode   Reviewer: claude
Branch: opencode/DES-26   Worktree: ../design-to-code-opencode-DES-26

## Goal
Make the browser preview clickable like a prototype: tapping elements follows their interactions from the IR.

## Read first
- AGENTS.md (rule 4: the preview reads the IR only)
- docs/spec.md section 6 (interactions and actions: `on tap|longpress`, `go Screen[.variant] [as sheet|modal]`, `back`, `state`)
- packages/compiler/src/ir/ (schema, README, `applyState`) for how interactions and states appear in the IR
- apps/preview/ (App.tsx, Render.tsx, layout.ts, URL-hash selection from DES-28) and .agents/handoff/DES-28.md

## Allowed files
- apps/preview/**
- .agents/handoff/DES-26.md

Do not edit packages/** or fixtures/** (other agents run in parallel).

## Acceptance criteria
- [ ] `on tap` / `on longpress` on any element run its action: `go X` pushes screen X onto a navigation stack, `go X as sheet` / `as modal` presents X over the current screen (sheet from the bottom with a scrim, modal centered), `back` pops (closes a sheet/modal first), `state s` switches the current screen to state `s` via `ir.applyState` (`state default` resets)
- [ ] `go X.variant` opens that screen variant
- [ ] Navigation stack and current state live in the URL hash with the existing selection, so reload keeps them; browser back/forward work
- [ ] Interactive elements show a pointer cursor and a subtle hover/press highlight; a toggle turns "prototype mode" off to inspect without navigating
- [ ] `overflow: scroll` with `snap` scrolls and snaps (pagers)
- [ ] Demo: on ListingDetail, tapping "Contact owner" opens ContactSheet as a sheet; back closes it; tapping the save button shows the saved state
- [ ] Tests (React Testing Library) for each action kind and the demo; full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit after each step, write .agents/handoff/DES-26.md, report with `hc send`, and stop.
