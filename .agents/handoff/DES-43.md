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

Reviewer: Claude (Sonnet 5.5) · 2026-11-08

Checks run: `pnpm --no-bail -r test` (compiler 281, figma-plugin 5, lsp 43, preview 20, mcp 1, vscode 1 pass; cli 1 fail = the known check.test.ts "22 files" vs 23), `pnpm lint`, `pnpm typecheck`, `pnpm format:check` clean; figma-plugin build clean, no tree changes; `pnpm exec dac check fixtures/listing` = 0 errors, 0 warnings in 23 files.

### Blocking

None.

### Non-blocking

- `docs/errors.md:26` intro still says "All DAC001–DAC051 diagnostics ... have severity `error`". Bump to DAC052. DAC052 entry itself has the full catalog format (rule, severity, bad input, exact diagnostic, range notes), and fixture `DAC052-figma.json` is covered by a test.
- A composed component mapped in `figma.json` (probe: `Card` composed, mapped) is accepted silently. Consider a DAC052 "mapped component is not native" or document that it is allowed.
- Any file named `figma.json` at any path is treated as the project mapping (`/(^|\/)figma\.json$/`). Fine for now; scope to the DS dir if unrelated JSON appears.
- Schema errors say e.g. `Invalid Figma mapping: Invalid option: expected one of "text"|...` with no field path; the range points at the key, so OK, but naming the path (`Button.props.label.kind`) would help.
- `ir/schema.test.ts`: composed fixture is built at module top level with a bare `expect(...)` outside a `test`, and by `source.replace(' native','')` plus appended bodies. Works and keeps all composed coverage (tree, slot marker, prop refs, state effects, descendant ids), but is brittle; a small helper or checked-in composed fixture would be sturdier.
- Variant/prop rename in `figma.json` is not indexed (handoff notes it). Not verified end to end in LSP; component rename is covered because the reference range is exactly the key text, and LSP loads `.json` sources.

### Verified

- All ten components are `native` with name/props/variants identical to main (IR compared per component; the three converted lost only their bodies). Screens source unchanged; IR screen diffs are only `composed`→`native`, dropped expansion children and shifted prop spans (+7 chars from ` native`). No composed component kept; justified in handoff.
- Mapping schema (Zod, strict): component key, `variants.<v>.properties` (Figma variant property values), `props.<p>.{name,kind}` with kinds text/boolean/instance swap/variant; README present.
- Scratch probe (deleted, tree clean) of 12 inputs: empty, `null`, `[]`, truncated, 100k-deep `[`, `__proto__`/`constructor`/`toString` keys, blank key, bad kind, unknown component/variant/prop, native missing, empty components. All gave ranged DAC052 diagnostics, none threw.
- Bundle `figmaKeys` derive from the mapping (`buildBundle` parses it with `FigmaMapping`, rejects mismatches); sample bundle regenerated with placeholder keys.
- Symbol index: mapping component keys are non-declaration `component` references with exact key range, file-order independent.

