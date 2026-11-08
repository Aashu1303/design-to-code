# DES-37: `dac export figma` and IR to auto layout frames

Linear: https://linear.app/design-to-code/issue/DES-37
Assignee: codex   Reviewer: claude
Branch: codex/DES-37   Worktree: ../design-to-code-codex-DES-37

## Goal
Turn compiled screens into real Figma frames. Add `dac export figma` to write the bundle, and make the plugin build one auto layout frame per screen per target profile. Native components become labelled placeholder frames for now; DES-38 swaps in real library instances (decision 0006).

## Read first
- AGENTS.md, docs/decisions/0006-figma-library-is-the-component-visual.md
- docs/spec.md section 5 (layout primitives: direction, gap, padding, alignment, hug/fill, overflow scroll, Space, List dividers)
- packages/figma-plugin/ (bundle schema, `buildBundle`, UI, main, build, README) and its handoff .agents/handoff/DES-36.md
- packages/compiler/src/ir/ (schema, README: token table, themes) and src/figma/ (mapping file)
- apps/preview/src/layout.ts (how the preview maps primitives to flexbox; Figma must match it)
- packages/cli/src/ (commands map; check.ts file collection; preview.ts lazy import pattern)
- Figma Plugin API: auto layout (layoutMode, itemSpacing, padding*, primaryAxisAlignItems, counterAxisAlignItems, layoutSizingHorizontal/Vertical, clipsContent, overflowDirection), variables (getVariableByIdAsync / importVariableByKeyAsync, setBoundVariable), documentAccess dynamic-page

## Allowed files
- packages/cli/** (new `export figma` command, tests)
- packages/figma-plugin/** (frame builder, main↔UI messaging, tests, README)
- pnpm-lock.yaml (only if needed; say why)
- .agents/handoff/DES-37.md

Do not edit packages/compiler/** or fixtures/**. If the IR lacks something, list it under Open questions.

## Acceptance criteria
- [ ] `pnpm exec dac export figma [path] [-o file]` compiles the project (same collection as `dac check`), fails with diagnostics on errors, and writes a bundle the plugin accepts (IR, profiles, Figma keys from the DS mapping file)
- [ ] Plugin: user loads the bundle, picks screens; main thread re-validates the bundle (never trusts the UI) and builds frames on a new or named page
- [ ] One frame per screen per target profile, sized from the profile viewport, with safe-area padding
- [ ] `Stack`/`Row`/`List` → auto layout (direction, gap, padding, alignment, hug/fill sizing); `Space` → spacer; `overflow: scroll` → clip content + scroll direction; List dividers
- [ ] Token values: gap/padding/radius/colors bound to Figma variables when a variable with the matching name exists in the file, else set from the IR token table value (light theme); report which were bound
- [ ] Native component instances → labelled placeholder frames carrying the element id and component/variant name (DES-38 replaces them); text props shown as text where cheap
- [ ] The frame-building logic is pure and unit-tested against a fake Figma API (node tree and properties for ListingDetail on all 3 profiles); a recorded snapshot of the node tree is committed
- [ ] README: how to export, load and run; known gaps
- [ ] Package tests per step, full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` at the end

## Out of scope
- Library instances (DES-38), prototype links and re-export in place (DES-39), fidelity report (DES-40).

## When done
Commit after each step, write .agents/handoff/DES-37.md, report with `hc send`, and stop.
