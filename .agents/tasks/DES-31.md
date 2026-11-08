# DES-31: Semantic IR diff engine

Linear: https://linear.app/design-to-code/issue/DES-31
Assignee: codex   Reviewer: claude
Branch: codex/DES-31   Worktree: ../design-to-code-codex-DES-31

## Goal
Compare two compiled IR projects and describe the changes as design changes ("Added HostCard under Attributes on ListingDetail", "Button.primary → Button.secondary on Checkout"), not text or pixel diffs. This is the core of readable design history on git (DES-32 `dac diff`/`dac log`, DES-33 visual diff, MCP `get_history`).

## Read first
- AGENTS.md, docs/plan.md (history goals), docs/spec.md section 8 (element ids: path ids, explicit `id:` pins, v0.2.1 `children/` and `#prop[n]`)
- packages/compiler/src/ir/ (schema, README: fully resolved IR, states/effects, token table), src/lower/README.md
- fixtures/listing/

## Allowed files
- packages/compiler/src/diff/** (new: engine, labels, text + JSON output, tests, fixtures under src/diff/fixtures/)
- packages/compiler/src/index.ts (export only)
- .agents/handoff/DES-31.md

Do not edit other compiler modules, packages/mcp/** (DES-29 runs in parallel) or packages/cli/** (`dac diff` is DES-32).

## Acceptance criteria
- [ ] `diffProjects(before, after)` returns a typed change list: screen added/removed; element added, removed, moved (parent or order), prop changed, variant changed, component swapped; state added/removed/changed; screen targets changed; component definition changes (props, variants, defaults); token value changes (per theme); navigation (`go` target, presentation) changes
- [ ] Elements matched by stable id; explicit-id siblings reordered show as a move, not remove+add; path-id renumbering from an insertion above does not produce spurious changes (match path-id elements by structure/props when ids shift)
- [ ] Readable labels: `AttributeRow[Bedrooms]` uses a distinguishing prop (text/label) rather than an index; each change names the screen and a short element path
- [ ] Output as plain text (one line per change, grouped by screen) and JSON (stable schema, documented); each change carries source ranges for before/after where present
- [ ] 15+ before/after fixture pairs (`.dac` sources compiled in the test) with expected change lists, including the listing flow edits from the plan's demo (add a HostCard, change a variant, add a state, add navigation, reorder a section)
- [ ] Deterministic output order; linear-ish on large screens (test)
- [ ] Compiler tests per step; full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` at the end

## When done
Commit after each step, write .agents/handoff/DES-31.md, report with `hc send`, and stop.
