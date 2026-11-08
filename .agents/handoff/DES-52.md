# DES-52 handoff

Implementation commit: `6a50a8b` on `codex/DES-52`.

## Changes

- Spec v0.3.0 implements decision 0007: native `parts` after props/variants, `on <trigger> <part>: <action>`, strict validation and overrides keyed by `(trigger, part)`. Added the authorized pointer line to decisions 0005 and 0006.
- Compiler parses/formats declarations and actions, inherits native parts, validates authored and merged state/screen-variant interactions, and indexes scoped part declarations/references (including mappings). DAC057–DAC062 each have a failing JSON project fixture and error-catalog entry. Added DES-49 regression tests for invalid enum values in screen props and state overrides.
- IR explicitly bumped to `0.3`, with regenerated JSON Schema and independent membership/uniqueness/mixed-action checks. Interaction `part` is optional. Component `parts` is optional, with omission meaning no parts, to preserve existing listing component shapes as required by the brief. Part-bearing natives emit their string array; extensions inherit it. Older version documents need the explicit version migration.
- Semantic diff identifies part actions by element/trigger/part, emits individual navigation changes and readable action targets, and ignores ordering of part action declarations.
- LSP completes declared parts after tap/longpress and actions after a part; component hover lists parts. Part symbols support highlighting and lookup; rename deliberately reports unsupported. MCP list/get component descriptions expose parts.
- Figma mapping accepts exact, nonempty component-relative child-name paths and rejects undeclared part keys with DAC052. Missing mappings remain compile-valid.
- Flow export resolves paths uniquely in the final instance after prop/variant configuration, groups reactions by resolved node, reports interaction gaps in `FlowReport.interactionGaps` and run warnings, and never falls back to the root or detaches. It scans all DAC-owned reaction nodes for cleanup even on unchanged frames, preserves unowned reactions on untargeted nodes, and includes mappings in existing per-frame hashes.
- Preview placeholders show one labelled button per authored part, disabled outside prototype mode. Tap, keyboard and longpress run the associated IR action; longpress suppresses the following tap. `go` retains push semantics.
- Rasoi AppBottomBar, AppTopBar and ConfirmDialog declarations/mappings use the brief's exact layer paths. Bottom bars link the other existing tabs (including Pantry.empty), BillDetail uses the back part, and DeleteBill has cancel/back and confirm/go Bills.
- Independent Rasoi fake library includes the real part layers. Tests cover target reactions, Back=true, dialog descendants, grouping triggers, removed actions, cleanup on unchanged frames, preserved library reactions, mapping-only re-export, and missing/ambiguous/hidden/unmapped targets.

## Approved scope additions

The lead approved these three version-only migrations in the task conversation on 2026-11-09:

- `fixtures/listing/ir/ListingDetail.ir.json`: IR version 0.2 → 0.3; no other fixture changes.
- `packages/figma-plugin/fixtures/listing.bundle.json`: contained IR version 0.2 → 0.3; bundle version unchanged.
- `packages/cli/src/live.test.ts`: expected live-revision IR version 0.2 → 0.3.

## Verification

- Full `pnpm test`: 875 tests passed across all nine packages/apps (compiler 405, plugin 118, LSP 108, CLI 91, evals 62, preview 53, MCP 28, VS Code 9, history 1).
- `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check`: passed.
- `pnpm exec dac check examples/rasoi`: 0 errors, 0 warnings in 38 files.
- Existing exact listing IR equality and snapshot tests pass with only their version updated. JSON Schema consistency test passes.
- Environment limitation, also recorded in DES-49: installed Node is 26.12.0, while `.nvmrc` requests 26.13.0. Checks used installed Node and pinned pnpm 12.16.1. No runtime or toolchain configuration changed.

## Decisions / open questions

No new behavior decisions beyond 0007. `parts` is contextual, so no lexer keyword was added. Empty part metadata stays omitted to preserve existing fixture shapes. No agents were started.

Real Figma desktop smoke test remains: verify nested reaction writes without detachment against the published library, and check overlay positioning using the existing flow-export instructions. Tests model the Figma APIs but cannot replace that check. Image hit-region bounds remain DES-24; this task implements the placeholder fallback.

The lead owns cross-review, `docs/handoff.md`, Linear updates and merge; none were changed by this worker.

## Review

Pending Claude cross-review by the lead.
