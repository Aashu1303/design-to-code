# DES-42 phase 2: Language server hover, autocomplete, colour swatches

Linear: https://linear.app/design-to-code/issue/DES-42 (phase 2; phase 1 merged)
Assignee: claude   Reviewer: codex
Branch: claude/DES-42b   Worktree: ../design-to-code-claude-DES-42b

## Goal
Finish the editor experience now that design-system rules are complete (DES-17/18/21): hover, autocomplete that only offers design-system names, and colour swatches.

## Read first
- AGENTS.md (reuse the compiler; never re-implement language rules)
- packages/lsp/ (README, server.ts, analysis, navigation, semantic) and .agents/handoff/DES-42.md
- packages/compiler: IR (components with props/types/defaults/variants, token table with light/dark values, profiles), symbol index, parser AST for the cursor context
- docs/spec.md sections 3-6

## Allowed files
- packages/lsp/**
- packages/compiler/src/** (lead-authorized after review B1): only to export a public, documented metadata/validation API the server needs (primitive names, props, types, defaults; token candidates for a prop with category + type compatibility; component-reference compatibility; enum values; slot accepted types), implemented once in the compiler and used by the compiler itself; no behaviour change
- .agents/handoff/DES-42b.md

Do not edit packages/compiler/** (if the compiler lacks something, work around it in the server and list it), packages/figma-plugin/** or packages/cli/**.

## Acceptance criteria
- [ ] Hover: component (native/composed, props with types and defaults, variants, slot, Figma key mapped or not), variant (its values), prop (type, default, current value), token (canonical path, type, light and dark values), screen in `go` (targets, states), profile (viewport, density, safe areas), state, id
- [ ] Autocomplete, context-aware from the partial AST: element names = DS components + primitives only; `.` after a component = its variants; property names = props declared on the component under the cursor (+ primitive props) not yet set; values = tokens of the prop's category, enum values, booleans, component references of the right type; `go ` = screens (and `Screen.variant`), `as ` = sheet/modal; `state ` = states of this screen; `targets: [` = profiles incl. built-ins. Never offers a name outside the design system (test)
- [ ] Colour swatches: `textDocument/documentColor` for colour token uses in .dac and colour tokens in token JSON (light value), and `colorPresentation` returning the token name (no raw colours in .dac)
- [ ] Works on half-typed files; latency per request under 50 ms on the sample (scaling-style test per DES-46 helper conventions)
- [ ] Protocol-level tests for each feature; README updated
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit after each step, write .agents/handoff/DES-42b.md, report with `hc send`, and stop.
