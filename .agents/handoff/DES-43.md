# DES-43 handoff

Branch: `codex/DES-43` · Worker: Codex · Date: 2026-11-08

## What changed

- All ten sample library components are native. AttributeRow, EmptyState and HostCard
  lost their bodies; existing native declarations remain. No composed component is retained:
  this sample has no pattern outside its hypothetical Figma library. Screens are unchanged.
- Added `fixtures/listing/ds/figma.json`: component keys, variant property values, and prop
  property names/kinds. All keys and property suffixes are explicitly fake placeholders.
- Added exported Zod `FigmaMapping` schema and project loader in compiler `src/figma/`.
  Successful `compile` exposes `figmaMapping` beside the IR. Mapping errors use DAC052,
  with catalog entry, failing fixture and tests. Component-key references enter the symbol
  index so existing LSP component rename updates the JSON mapping too.
- Regenerated listing IR and lowerer snapshot. Schema tests preserve composed-tree,
  slot-marker, prop-reference, state-effect and descendant-id coverage using local composed
  HostCard/AttributeRow fixtures built from sample inputs with local bodies.
- `buildBundle(project, mapping, profiles?)` derives `figmaKeys` from the checked mapping
  and includes `figmaMapping` metadata for later variant/property application. Regenerated
  the sample bundle; sample build reads the DS mapping directly. Updated compiler, fixture
  and plugin READMEs.

## Decisions and compatibility

- Mapping is opt-in for compilation: projects without `figma.json` still compile for other
  consumers. When supplied, every native component, including inherited native identity,
  must have a mapping entry. One mapping per project; multiple files are diagnosed.
- Prop and variant maps may be partial (slots, image collections, ratios and icon references
  have no fabricated Figma component properties). All mapped DAC names must exist.
- Missing native entries point at their component declaration; JSON errors point at the
  offending key or syntax failure. No Figma API calls or remote-key validation.
- Older scaffold bundles without mapping metadata still parse; the builder requires a
  mapping and rejects missing native keys or inconsistent mapping/key metadata.
- Scope extension explicitly authorized by lead t1: `packages/compiler/src/ir/schema.test.ts`
  to preserve composed fixture coverage. No CLI, preview or LSP files edited.

## Verification

- Compiler step: 281 compiler tests pass, including 15 mapping tests (all property kinds,
  malformed/schema/name/missing-entry failures, inheritance, multiple files, BOM/ranges,
  file-order independence and symbol references).
- Figma plugin: 5 tests pass; plugin build and sample generation pass.
- `pnpm exec dac check fixtures/listing`: **0 errors, 0 warnings in 23 files**.
- `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `git diff --check`: pass.
- Ran full `pnpm test`; then `pnpm --no-bail -r test` to verify every package despite
  the known failure. **410 tests pass, 1 fails**, only `packages/cli/src/check.test.ts:60`:
  expects 22 sample files, now 23 after adding figma.json. Lead informed and will update
  the count at merge; CLI is prohibited scope and overlaps DES-28. All 43 LSP and 20
  preview tests pass. No other failing tests.
- Environment: pnpm 12.16.1; installed Node 26.12.0 (the repo pins unavailable 26.13.0).
  No dependencies or lockfile changed.

## Commits

- `c4e62ec` compiler mapping schema, loader, diagnostics, docs and tests.
- `b350c25` native listing conversion, mapping, generated IR/snapshot, composed test fixtures.
- `06a8f03` compiler mapping component references for rename.
- `fe88f85` mapping-driven Figma bundle and generated sample.

## Open questions / lead follow-up

- Update CLI file-count expectation from 22 to 23 at merge, then rerun full checks.
- Cross-review is pending (Claude); lead owns review, docs/handoff.md and merging.
- Mapping variant keys are validated but not indexed as variant references; LSP's current
  owner recovery is AST-based. Variant rename can safely refuse via dry-run DAC052 until
  JSON variant ownership is supported by the symbol/LSP contract. Props are likewise
  outside the existing compiler symbol kinds. No silent broken rename is accepted.
- Real Figma keys and property identifiers are intentionally deferred to DES-22/import.

## Review

Pending Claude cross-review.
