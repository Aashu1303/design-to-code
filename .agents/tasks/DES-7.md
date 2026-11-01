# DES-7: Hand-write sample DS and listing flow

Linear: https://linear.app/design-to-code/issue/DES-7
Assignee: claude   Reviewer: codex
Branch: claude/DES-7   Worktree: ../design-to-code-claude-DES-7
Starts after: DES-5 merged (and DES-10, for the fixtures/ folder)

## Goal
Real files in the language, written by hand, to stress-test the spec before any compiler exists. They become the compiler's test fixtures.

## Read first
- AGENTS.md
- docs/spec.md
- docs/plan.md section 6 (listing example)

## Allowed files
- fixtures/listing/ds/** (tokens, components, profiles)
- fixtures/listing/screens/**
- fixtures/listing/NOTES.md (spec problems found while writing)

## Acceptance criteria
- [ ] Tokens: color, type scale, spacing, radius (W3C Design Tokens JSON)
- [ ] ~10 components: NavBar, Button (primary, secondary, ghost), IconButton, Text (title, body, caption), Label, ImagePager, AttributeRow, HostCard, EmptyState, Sheet
- [ ] 3 profiles: ios/iphone-15, android/compact, web/desktop
- [ ] Screens: ListingList, ListingDetail (+ saved state, + empty attributes state), ContactSheet
- [ ] Navigation wired: list → detail → contact sheet → back
- [ ] Every file follows docs/spec.md exactly
- [ ] Every awkward or ambiguous spot logged in NOTES.md as a proposed spec change (don't edit docs/spec.md)

## Out of scope
- Any code; changing the spec.

## When done
Write .agents/handoff/DES-7.md and stop.
