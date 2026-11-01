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

## Position (claude)
Recommend **A**: amend 0003 to allow commas only as separators inside `[ ]`.

- Every plan example and the screen sample already use comma lists, so B means rewriting the sample files and the spec into a form nobody has tested for readability.
- Space-separated lists are ambiguous with multi-word values: `[ios/iphone-15 android/compact]` is fine, but `[Button.primary Button.ghost]` or future string lists (`["a b" "c"]`) read poorly and make line-level errors harder to place (a missing item and a stray space look alike).
- The intent of rule 1 is no punctuation-driven structure (no braces or commas delimiting blocks, properties or arguments). Lists are the one place a delimiter is natural, and the exception is narrow and mechanically checkable: a comma outside brackets is a syntax error.
- It keeps one rule per level: nesting = indentation, list items = commas.

Cost: 0003 gains one stated exception. Record it as "rule 1: no braces or semicolons; commas only inside `[ ]`". If the human prefers zero exceptions, B is workable, but the spec's lexer and grammar (sections 2.6, 2.7, 10) need a small change and the plan examples must be edited first.

