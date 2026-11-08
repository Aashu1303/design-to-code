# DES-39: Export the whole flow to Figma with prototype links

Linear: https://linear.app/design-to-code/issue/DES-39
Assignee: claude   Reviewer: codex
Branch: claude/DES-39   Worktree: ../design-to-code-claude-DES-39

## Goal
One export puts a whole flow on a Figma page, laid out by navigation order, with `go` / `back` / `as sheet` / `as modal` as real Figma prototype links, and re-export updates frames in place.

## Read first
- AGENTS.md, docs/decisions/0006, docs/spec.md section 6-7 (interactions, states)
- packages/figma-plugin/ (frames.ts, library.ts, main.ts, fake Figma API, README) and .agents/handoff/DES-37.md, DES-38.md, DES-44.md
- packages/compiler/src/ir/README.md (`applyState`, interactions)
- Figma Plugin API: `reactions` (setReactionsAsync under dynamic-page), actions NODE navigation NAVIGATE / OVERLAY / BACK, overlay positioning, `flowStartingPoints`, plugin data for stable identity

## Allowed files
- packages/figma-plugin/**
- .agents/handoff/DES-39.md

Do not edit packages/compiler/**, packages/evals/**, apps/** (other agents run in parallel).

## Acceptance criteria
- [ ] Export all screens plus every named state (as its own frame, `Screen / state`) on one page, laid out left to right by navigation order from a start screen (default: first screen not targeted by any `go`), rows per device profile
- [ ] `go X` → NAVIGATE to X's frame; `as sheet` → OVERLAY anchored bottom; `as modal` → OVERLAY centred; `back` → BACK; `state s` → NAVIGATE to the `Screen / s` frame; set on the element's node (instance or frame) with ON_CLICK; longpress → ON_PRESS (or document the closest Figma trigger)
- [ ] Flow starting point set on the start screen per profile
- [ ] Re-export updates frames in place: identify frames by plugin data (screen, state, profile); replace contents, keep position and the frame node; remove frames for screens that no longer exist (report them); never duplicate
- [ ] Fake Figma API models reactions/setReactionsAsync validation, overlays, flow starting points; tests for each action kind, layout order, re-export idempotence (second export changes nothing), and an edit changing only the affected frames
- [ ] README: how to play the listing flow in Figma prototype mode
- [ ] Package tests per step; full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` at the end

## When done
Commit after each step, write .agents/handoff/DES-39.md, report with `hc send`, and stop.
