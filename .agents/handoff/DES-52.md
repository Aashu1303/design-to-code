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

Reviewer: Claude (cross-review, 2026-11-09). Verdict: **approve with non-blocking follow-ups**. Nothing blocks merge.

Verified: `pnpm test` (875 pass), `pnpm lint`, `pnpm typecheck`, `pnpm format:check` all green; `dac check examples/rasoi` 0 errors / 0 warnings in 38 files. Files outside the allowed list are exactly the three approved version-only migrations (`fixtures/listing/ir/ListingDetail.ir.json`, `packages/figma-plugin/fixtures/listing.bundle.json`, `packages/cli/src/live.test.ts`). Checked against 0007: spec/EBNF, parser + formatter round trip, DAC057-062 (each has a failing fixture, a test and an errors.md entry), IR 0.3 + JSON schema, `(element, trigger, part)` diff identity, state overrides by `(trigger, part)`, LSP completion/hover, MCP parts, mapping DAC052, plugin exact-path resolution after variant switch, cleanup of removed reactions (also on unchanged frames), gaps reported and never moved to root, mapping in frame hash, Rasoi wiring (tabs, `back`, dialog buttons, layer paths as briefed).

### Blocking

None.

### Non-blocking

1. `docs/spec.md:140` renumbered Slots 3.2.4 -> 3.2.5 but left stale refs: `docs/spec.md:238` ("section 3.2.4") and eight `Rule: spec §3.2.4` lines in `docs/errors.md` (DAC022-DAC029 range, lines ~555-713) now point at Parts. Fix: change those to §3.2.5 (or insert Parts as 3.2.5 and keep Slots 3.2.4 to avoid churn).
2. `docs/errors.md:1351-1369`: new DAC057-062 entries drop the `Rule: spec §... Severity:` line the older entries use, and there are two blank lines before DAC057. Fix: add `Rule: spec §3.2.4 / §6. Severity: error.` to each and remove the extra blank line.
3. `apps/preview/src/Render.tsx` (`PartButton`, ~L170-196; `useInteractions` ~L104): a part with only `longpress` gets no `onClick`, so a click on its button bubbles to the parent's bare `tap` and navigates; likewise a part `tap` pointerdown bubbles to a bare `longpress` timer on the parent. Bare `tap` and part `longpress` are legal together (DAC061 is per trigger). Fix: `stopPropagation` on click/pointerdown in `PartButton` always, and add a test (bare tap + part longpress). Also the placeholder is `role="button"` with nested `<button>`s (nested-interactive a11y); consider dropping role/tabIndex from the placeholder when it has part buttons.
4. `packages/compiler/src/lower/parts.ts:505-511` and `packages/compiler/src/lower/index.ts:~713`: `validateParts` only runs when no earlier errors exist, so part errors appear only after other errors are fixed. Acceptable, but note it in `docs/errors.md`, or run it unconditionally on partial output.
5. DAC058 "composed declaration attempts a parts block" (`declarations.ts:~318`) has no dedicated fixture; the DAC058 fixture covers only the partless-native action case. Fix: add a second case (or `DAC058-composed.json`) and a test.
6. `packages/figma-plugin/src/flow.ts:~337` treats a `visible === false` target as a gap ("hidden target"). This follows the spec text but is not in decision 0007 item 5 (missing/ambiguous only). Keep, but mention in 0007 or the plugin README so designers know why a hidden layer gives a gap.
7. Real Figma still unverified (as the worker noted): `setReactionsAsync` and `setPluginData('dacReactions')` on nested instance sublayers. If Figma rejects either, the write error path reports a gap rather than silently succeeding, which is the right failure mode. The lead should run the desktop smoke test before relying on it.
