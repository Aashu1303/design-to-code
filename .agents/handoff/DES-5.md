# Handoff: DES-5

Agent: claude   Branch: claude/DES-5   Commit: see `git log -1` on branch

## What changed
- Added `docs/spec.md` (only file touched besides this handoff): lexical rules, top-level forms, layout primitives, interactions, states, ids, EBNF grammar, Excluded section, plan-example walkthrough, Questions section (19 items).

## Decisions I made (and why)
Plan was silent, so I picked the smallest rule and listed each under Questions in the spec:
- Comments: `#` to end of line.
- Commas allowed only inside `[ ]` (plan rule 1 says no commas, but its lists use them).
- Ids: IR id is `Screen:Name[n]/...` (1-based same-name sibling index); `id:` pin replaces the path. State overrides target explicit ids only.
- `extends`: derived may add props, change defaults, optionally replace root tree.
- Screen variants (`screen X.v extends X`): body is override groups only.
- Layout primitive property set beyond what the plan shows (`align`, `height`, `scroll`, `snap`, `fill`/`hug`) is my invention.
- Prop reference (`icon: icon`) treated as parameter substitution, not a variable.

## Open questions
See spec section 13. Highest impact: Q6 (slots/children), Q7 (prop types), Q8 (return from a state), Q11 (variant bodies), Q15 (multi-file imports).

## How to verify
- Read `docs/spec.md`; check section 12 against `docs/plan.md` section 6 examples.
- Grammar is untested (no code in scope). Reviewer should hand-parse the plan examples against section 10.
- `git diff main --stat` should show only `docs/spec.md` and this file.

## Review
