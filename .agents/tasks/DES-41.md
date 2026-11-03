# DES-41: Error catalog v0.2: codes for spec v0.2 rules

Linear: https://linear.app/design-to-code/issue/DES-41
Assignee: codex   Reviewer: claude
Branch: codex/DES-41   Worktree: ../design-to-code-codex-DES-41

## Goal
Bring `docs/errors.md` up to spec v0.2: add codes for the rules v0.2 introduced, and fix the deferred notes from the DES-6 review.

## Read first
- AGENTS.md
- docs/spec.md (v0.2), especially 2.6-2.7, 3.2.2-3.2.4, 3.3 (screen variants), 10, 11
- docs/decisions/0003-*.md (comma rule as amended) and docs/decisions/0005-component-model.md
- docs/errors.md (current catalog, DAC001-DAC014)
- .agents/handoff/DES-6.md, section `## Review` (findings 1-6)

## Allowed files
- docs/errors.md
- .agents/handoff/DES-41.md (new)

## Acceptance criteria
- [ ] New codes from DAC015 up, same shape as existing ones (minimal bad input, exact one-sentence message, hint, code frame with correct line:column and caret), for at least:
  - stray comma outside `[ ]` (e.g. `gap: md, padding: sm`)
  - variant: duplicate variant name; variant named like a prop; variant line overriding an undeclared prop
  - native: native component with a root element; `native` combined with `extends`; non-native, non-extends component without a root
  - slot: children under an instance of a component with no slot; child not matching `Slot<T>`; `children:` written as a property on an instance; `children` marker missing, repeated, or present without a slot; slot prop not named `children` or more than one slot prop
  - screen variant: body mixing override groups and an element tree; inherited state naming an id the replacement tree lacks; variant name/base mismatch (`screen A.x extends B`)
- [ ] Screen variant-of-variant gets its own code, split from DAC013 (DAC013 stays component two-level extends)
- [ ] Rendering template gutter matches the examples (DES-6 review finding 2)
- [ ] Plainer wording in DAC002, DAC004, DAC011 and anywhere "explicit id" appears (finding 3)
- [ ] Hint examples are sensible and exist in the example context; no `go Home` from screen Home (finding 6)
- [ ] Reserve a warning code range (e.g. DAC1xx) and state it; assign the prop-shadows-token warning (spec 3.2 / 13 item 4) as the first warning with an example
- [ ] Existing DAC001-DAC014 keep their meaning; extend the "Example context" section with whatever new DS assumptions the new examples need (e.g. a native component, a slot component)
- [ ] Update the status line at the top to v0.2

## Out of scope
- Changing docs/spec.md or docs/decisions/. If a rule is unclear or seems wrong, list it under "Open questions" in the handoff; do not invent semantics.
- Fixtures, code, tests.

## When done
Commit on your branch, write .agents/handoff/DES-41.md, report with `hc send`, and stop.
