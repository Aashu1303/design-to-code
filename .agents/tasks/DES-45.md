# DES-45: Diff: composed→native changes without echoing unchanged values

Linear: https://linear.app/design-to-code/issue/DES-45
Assignee: codex   Reviewer: claude
Branch: codex/DES-45   Worktree: ../design-to-code-codex-DES-45

## Goal
`dac log ListingDetail fixtures/listing` on this repo shows noise for the DES-43 commit (b350c25), e.g. `component swapped …AttributeRow[Bedrooms] (AttributeRow → AttributeRow)` and `prop changed … (EmptyState.noAttributes → EmptyState.noAttributes)`. Report a composed↔native switch as one design-system change and never print `X → X`.

## Allowed files
- packages/compiler/src/diff/** (engine, tests, snapshots, README)
- .agents/handoff/DES-45.md

## Acceptance criteria
- [ ] A component switching composed↔native is one DS change ("AttributeRow is now a library component" / "…is now composed")
- [ ] No element change is reported when the before/after rendered values are equal; a test asserts no output line contains `X → X` for equal sides across all fixtures
- [ ] Regression fixture reproducing the DES-43 conversion; `pnpm exec dac log ListingDetail fixtures/listing -n 5` shows at most one line per converted component for that commit (paste it in the handoff)
- [ ] JSON contract unchanged or bumped with a note
- [ ] Compiler tests per step; full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` at the end

## When done
Commit after each step, write .agents/handoff/DES-45.md, report with `hc send`, and stop.
