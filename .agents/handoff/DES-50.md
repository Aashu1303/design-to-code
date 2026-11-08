# DES-50 handoff

Branch: `codex/DES-50`; implementation commit: `3bc3a22`.

## Changes

- Native instances without explicit width fill vertical auto layout parents, including staged slot children. Horizontal parents retain library sizing; explicit width wins.
- Slot defaults are removed only after all DAC children build and append successfully. Failure rollback keeps defaults; no DAC children preserves library content.
- Both export paths infer sheet/modal presentation with the preview rule. Overlay frames are transparent, omit safe-area padding, hug height, and modals hug width. Flow hashes include presentation and a renderer version so existing exports receive fixes without forced refresh. Frame identity, designer positions, and overlay reactions remain intact.
- Both export paths place new frames 80 pixels beyond all existing top-level page content.
- Regressions cover slot sizing/default replacement/preservation/failure, explicit widths, overlay re-export, canvas placement, and Rasoi AppCard slots/BillLineRow fill.

## Validation

Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, and `pnpm format:check` passed. After the final additional regression, plugin suite passed: 7 files, 106 tests. Lint, typecheck, formatting rerun after final edits also passed. `git diff --check` passed.

## Decisions and open questions

No language or architecture decisions changed; edits limited to allowed files. Real Figma smoke verification remains for the human: the fake checks sizing modes and fills, not calculated auto layout geometry. Cross-review and shared `docs/handoff.md` updates remain with the lead per worker workflow.

## Review

Reviewer: Claude. Verdict: **approve, no blocking findings.** `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` all pass on `codex/DES-50` (3bc3a22).

Checked against the real Figma Plugin API:
- `layoutSizingHorizontal = 'FILL'` is set after `parent.appendChild(instance)` and only when `parent.layoutMode === 'VERTICAL'` (`frames.ts:237`). Valid. Slot children are staged in a frame with the slot's layout mode and keep FILL when moved into the slot. The fake enforces "FILL only under auto layout", so tests catch ordering mistakes.
- Slot defaults are captured before staging and removed only after all appends succeed (`frames.ts:264,280`). Removing SLOT children is allowed in Figma. The failure path keeps defaults (existing "second-child failure" test asserts `destination.children == [existing]`).
- Overlay `fills = []` is applied after `color()` so the bound background paint is cleared; re-export runs `configure(frame)` again, so sizing updates.
- Placement uses all top-level page nodes in both flow and single-screen export.

### Blocking

None.

### Non-blocking

1. `frames.test.ts` (no `presentation` case): single-screen `buildFrames` overlay path (`frames.ts:525`) has no test; only flow overlay is covered (`flow.test.ts:662`). Fix: add a test in `frames.test.ts` that a sheet and a modal screen via `buildFrames` get `fills == []`, zero padding, HUG vertical (and HUG horizontal for modal).
2. `frames.ts:446-462`: `configure` reapplies the white fill and safe-area padding every time, so overlay-to-push re-export is correct, but no test covers it (screen changes from sheet to push and frame regains fill, padding, FIXED height). Fix: add that re-export case next to `flow.test.ts:662`.
3. `frames.ts:44-72`: `presentationOf` duplicates `apps/preview/src/project.ts:10` (apps/preview was out of scope). Fix: follow-up ticket to move it into a shared package (compiler IR helpers) so the two cannot drift.
4. `frames.ts:280`: if a `child.remove()` throws midway, some defaults are already gone while the catch only removes the new nodes, so the library default is partially lost. Unlikely in the real API. Fix: none needed; optional comment or accept.
5. `frames.ts:455-459`: modal HUG width and sheet HUG height with children that use `fill`/`height: fill` collapse to content size in Figma. Probably the intent; confirm in the real-Figma smoke run with the Rasoi sheet/modal screens.
6. `frames.ts:41` `pageRight` hardcodes the 80 gap while `buildFrames` uses `+ 80` separately. Fix: share one `GAP` constant.
7. Real Figma geometry (calculated FILL/HUG sizes) remains unverified by the fake; handoff already flags this for the human.

### Acceptance coverage

- Column FILL / row keeps size / explicit width wins / slot child: covered (`frames.test.ts` width test.each, slot sizing).
- Slot defaults removed only with DAC children, failure keeps defaults, none keeps default: covered.
- Sheet/modal transparent hugging frames, re-export resizes: covered in flow only (see 1).
- Placement right of all page nodes, flow and single-screen: covered.
- `rasoi.test.ts` AppCard slot has only DAC children, BillLineRow FILL: covered.
