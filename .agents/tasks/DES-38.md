# DES-38: Map DS components to Figma library instances

Linear: https://linear.app/design-to-code/issue/DES-38
Assignee: codex   Reviewer: claude
Branch: codex/DES-38   Worktree: ../design-to-code-codex-DES-38

## Goal
Exported screens use the team's real Figma components, not lookalikes (decision 0006). Replace the DES-37 placeholder frames with library instances created from the keys in `ds/figma.json`, with variants and props mapped to Figma variant and component properties.

## Read first
- AGENTS.md, docs/decisions/0006-figma-library-is-the-component-visual.md
- packages/figma-plugin/ (frames.ts builder, main.ts, fake Figma API in tests, README) and .agents/handoff/DES-37.md
- packages/compiler/src/figma/ (mapping schema: component key, variant properties, prop → component property name + kind)
- Figma Plugin API: importComponentByKeyAsync / importComponentSetByKeyAsync, createInstance, setProperties (variant, TEXT, BOOLEAN, INSTANCE_SWAP with `#id` suffixed property names), componentProperties, layoutSizing on instances, swapComponent

## Allowed files
- packages/figma-plugin/**
- .agents/handoff/DES-38.md

Do not edit packages/cli/**, packages/mcp/** or packages/compiler/** (DES-32 runs in parallel). If the mapping or IR lacks something, list it under Open questions.

## Acceptance criteria
- [ ] Each native element with a mapping becomes an instance: import the component (or component set) by key, pick the variant via the mapped variant property values, set mapped props (text, boolean, instance swap by key, variant) resolving Figma's suffixed property names
- [ ] Instances keep the element id, component and variant in plugin data; sizing follows the IR (hug/fill) like the placeholders did
- [ ] Unmapped components, missing keys, failed imports (unpublished/no access) and unmappable props fall back to the labelled placeholder marked `unmapped`, never abort the export; the run report counts instances vs placeholders and lists each fallback with its reason and source file:line
- [ ] Imports are cached per key per run; slot children of native components with a slot are placed per the mapping or reported as a gap (decide and document)
- [ ] Changing a variant in the language changes the instance's variant on re-export (test via the fake API)
- [ ] Fake Figma API extended faithfully (component sets, variant properties, suffixed property names, setProperties validation, import failures); tests: listing flow ≥ 90% instances with the sample mapping when every key resolves; fallback cases
- [ ] README: how to point the sample mapping at a real library to try it, known gaps
- [ ] Package tests per step; full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` at the end

## Out of scope
- Prototype links and re-export in place (DES-39), fidelity report UI (DES-40; a basic count in the run report is in scope).

## When done
Commit after each step, write .agents/handoff/DES-38.md, report with `hc send`, and stop.
