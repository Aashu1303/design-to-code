# DES-5: Write language spec v0.1

Linear: https://linear.app/design-to-code/issue/DES-5
Assignee: claude   Reviewer: codex
Branch: claude/DES-5   Worktree: ../design-to-code-claude-DES-5

## Goal
Turn `docs/plan.md` section 6 into a complete, precise spec that a compiler can be built against.

## Read first
- AGENTS.md
- docs/plan.md (sections 3, 6)
- docs/decisions/0002-no-logic.md, 0003-syntax.md

## Allowed files
- docs/spec.md (new)

## Acceptance criteria
- [ ] Lexical rules: indentation (2 spaces, tabs are errors), identifiers (Capitalized vs lowercase), strings, numbers, ratios (`16:9`), sizes (`393x852`), lists, comments
- [ ] Top-level forms: `use`, `component` (with `props`, defaults, `extends`), `screen` (with `targets`, `state` blocks, `screen X.state extends X`), `profile`
- [ ] Layout primitives `Stack`, `Row`, `List`, `Space` and their properties
- [ ] Interactions: `on tap`, `on longpress`; actions `go`, `go … as sheet|modal`, `back`, `state`
- [ ] Element ids: path-based by default, explicit `id:` pins
- [ ] Grammar in EBNF
- [ ] Every example in plan section 6 is valid under the spec
- [ ] An "Excluded" section restating the no-logic rule
- [ ] A "Questions" section listing anything the plan left ambiguous (don't invent answers silently)

## Out of scope
- Error messages (DES-6), sample files (DES-7), any code.

## When done
Write .agents/handoff/DES-5.md and stop.
