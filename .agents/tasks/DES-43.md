# DES-43: Sample DS: library components as native, with a Figma mapping file

Linear: https://linear.app/design-to-code/issue/DES-43
Assignee: codex   Reviewer: claude
Branch: codex/DES-43   Worktree: ../design-to-code-codex-DES-43

## Goal
Bring the listing sample in line with decision 0006: components that would live in a Figma library are `native` (props and variants only, no body), and the DS gets a Figma mapping file the export bundle reads its keys from. No language syntax change.

## Read first
- AGENTS.md, docs/decisions/0005-component-model.md (item 2, native), docs/decisions/0006-figma-library-is-the-component-visual.md
- docs/spec.md (native components), docs/errors.md (DAC019/020 etc.)
- fixtures/listing/ds/components/*.dac, fixtures/listing/screens/*, fixtures/listing/ir/ListingDetail.ir.json
- packages/compiler/src/lower/ (how native vs composed lowers), src/tokens/ (how DS JSON files are loaded and diagnosed, a good model for the mapping file)
- packages/figma-plugin/src/index.ts (bundle schema, `buildBundle`, `figmaKeys`), packages/figma-plugin/build.mjs (`sample`)

## Allowed files
- fixtures/listing/ds/** (components to native; new mapping file, e.g. `ds/figma.json`)
- fixtures/listing/ir/ListingDetail.ir.json, packages/compiler/src/lower/__snapshots__/** (regenerate as the IR changes)
- packages/compiler/src/figma/** (new: mapping file schema, loader, diagnostics) and the minimal wiring in packages/compiler/src/lower/** and src/index.ts to load it with the project and expose it (e.g. on `CompileResult`)
- packages/figma-plugin/** (bundle reads keys from the mapping; regenerate the sample bundle)
- fixtures/errors/** and docs/errors.md (new code(s) for mapping errors, full catalog format)
- packages/compiler/src/ir/schema.test.ts (only to replace sample composed components with local fixtures; lead-authorized)
- .agents/handoff/DES-43.md

Do not edit apps/preview/** or packages/cli/** (DES-28 runs in parallel).

## Acceptance criteria
- [ ] Library-like components (Button, IconButton, Text, Label, NavBar, ImagePager, HostCard, AttributeRow, EmptyState, Sheet) are `native`; keep a composed component only where it shows a pattern not in Figma, and say which in the handoff. Screens unchanged
- [ ] Mapping file format: per component its Figma component key, per variant the Figma variant property values, per prop the Figma component property name and kind (text, boolean, instance swap, variant); documented in a README; JSON with a Zod schema
- [ ] Loaded with the project: malformed file, unknown component/variant/prop, and a native component missing from the mapping are ranged diagnostics with catalog codes and fixtures; never throws
- [ ] `pnpm exec dac check fixtures/listing` passes clean; listing IR snapshots and ListingDetail.ir.json updated
- [ ] The Figma bundle's `figmaKeys` come from the mapping file; the sample bundle regenerated and carries keys (placeholder keys are fine for the sample, clearly marked)
- [ ] Compiler tests per step; full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` at the end

## Out of scope
- Real Figma API calls, `import-ds` (DES-22), preview images (DES-24), creating instances in Figma (DES-38).

## When done
Commit after each step, write .agents/handoff/DES-43.md, report with `hc send`, and stop.
