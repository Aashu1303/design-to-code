# DES-44: Figma export: place children inside library instances (slot mapping)

Linear: https://linear.app/design-to-code/issue/DES-44
Assignee: codex   Reviewer: claude
Branch: codex/DES-44   Worktree: ../design-to-code-codex-DES-44

## Goal
Native components that take children (Sheet, NavBar) export as real library instances with their children inside, instead of placeholders.

## Read first
- AGENTS.md, docs/decisions/0006
- packages/compiler/src/figma/ (mapping schema, loader, DAC052) and its README
- packages/figma-plugin/src/library.ts, frames.ts, fake Figma API in tests; .agents/handoff/DES-38.md (review on slot parents)

## Allowed files
- packages/compiler/src/figma/** (add `slot` to the mapping schema and validation)
- packages/figma-plugin/** (place children into the slot)
- fixtures/listing/ds/figma.json (add slots for Sheet and NavBar), fixtures/errors/** (DAC052 slot fixtures)
- docs/errors.md (DAC052 notes only), packages/figma-plugin/fixtures/listing.bundle.json (regenerate via `pnpm --filter @dac/figma-plugin sample`)
- .agents/handoff/DES-44.md

Do not edit apps/preview/**, packages/cli/** or packages/mcp/** (other agents run in parallel).

## Acceptance criteria
- [ ] Mapping `slot` per component: the name of a frame layer inside the Figma component (or an INSTANCE_SWAP property) that receives children; validated (DAC052 for a slot on a component without a slot prop, missing slot when the component has a slot prop is a warning-free fallback)
- [ ] Export finds that layer in the instance and appends the children's frames there (detach only if Figma requires it; report it), keeping auto layout; children sizing follows the IR
- [ ] Missing layer, wrong type or failed placement → the existing marked placeholder fallback with a reason in the run report
- [ ] Fake Figma API models nested layers, findOne by name inside instances and the append rules for instance children (Figma forbids appending into instance sublayers unless they are slots or the instance is detached: model the real rule)
- [ ] Listing flow: Sheet and NavBar export as instances with children inside (with sample keys resolving); tests
- [ ] Package tests per step; full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` at the end

## When done
Commit after each step, write .agents/handoff/DES-44.md, report with `hc send`, and stop.
