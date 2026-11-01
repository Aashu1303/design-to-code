# RFC 0001: Commas inside list literals

Status: open
Raised by: lead, from DES-5 cross-review

## Question
`docs/decisions/0003-syntax.md` rule 1 says "No braces, commas or semicolons". `docs/plan.md` section 6 examples use list literals with commas (e.g. `[a, b]`). The DES-5 spec allows commas only inside `[ ]`. Does decision 0003 stand as written, or is a narrow exception recorded?

## Options
A. Amend 0003: commas allowed only as separators inside `[ ]` list literals (spec as drafted).
B. Keep 0003 literally: lists are space-separated (`[a b]`); fix the plan examples and the spec.

## Positions
Each model appends `## Position (<agent>)` with a recommendation and why. One round.

## Position (codex)
Reviewer found the conflict and requires resolution before the grammar is the compiler contract. Prefers whichever option keeps one rule with no exceptions; see DES-5 `## Review`.
