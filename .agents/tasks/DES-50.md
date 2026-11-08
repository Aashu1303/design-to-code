# DES-50: Figma export fixes from the first real Rasoi run

Assignee: codex   Reviewer: claude
Branch: codex/DES-50   Worktree: ../design-to-code-codex-DES-50

## Goal
The human exported `examples/rasoi` into real Figma with the Rasoi library. Instances, variants, text and nested labels work. Four plugin bugs remain (seen in screenshots):

1. **Library instances overflow the screen.** Rasoi components are designed at 360 wide. In a 360 frame with 16 padding they keep their fixed library width and stick out on the right (amounts "₹284.0", chips, bottom bar clipped). The preview already stretches components: `apps/preview/src/layout.ts` `componentSizing` (a native element with no `width` prop inside a column stretches; in a row it keeps its size). The plugin must apply the same rule: an instance appended to a VERTICAL auto layout parent with no `width` prop gets `layoutSizingHorizontal = 'FILL'`; explicit `width` still wins; HORIZONTAL parents keep library sizing. Also apply it to slot children (their staging/slot layout mode decides the axis).
2. **Slot default content stays.** Filling a SLOT appends our children after the library's sample content (AppCard shows its sample "October bills / 3 bills · tap to review" above ours; AppBottomSheet shows sample "Fridge / Freezer / Shelf" rows). When DAC supplies slot children, remove the slot's existing children first (only after the new children built successfully, so a failure leaves the library default intact). An instance with no DAC slot children keeps the library default.
3. **Sheet and modal frames are full-screen white frames** with the content at the top. Screens presented `as sheet`/`as modal` (every `go` to them uses that presentation; see `presentationOf` in `apps/preview/src/project.ts` for the rule) must export as overlay-sized frames: sheet = viewport width, height hugs content, no safe-area top padding; modal = hugs both axes; both with no fill (transparent) so the overlay shows the screen beneath. Keep the existing overlay reactions from DES-39. Re-export of an existing frame must apply the new sizing.
4. **New frames overlap existing canvas content.** Frames were placed at x=0 on top of frames from an earlier export (labels overlapped). Flow export currently only looks at its own `dacFlow` frames; `buildFrames` starts at x=0. New frames must start to the right of everything already on the page (all top-level nodes), keeping existing frames where the designer put them.

## Allowed files
- packages/figma-plugin/src/** (frames.ts, flow.ts, library.ts if needed, figma-fake.ts, tests, snapshots)
- .agents/handoff/DES-50.md

Do not touch examples/ (the lead is restructuring the Rasoi screens in parallel) or apps/preview.

## Acceptance criteria
- [ ] Column instances without `width` FILL; row instances keep library size; explicit width wins; tests including a slot child
- [ ] Slot defaults removed only when DAC children were placed; failure path keeps defaults; tests
- [ ] Sheet/modal screens export overlay-sized transparent frames; re-export resizes; tests
- [ ] New frames placed right of all existing top-level page nodes in both flow and single-screen export; tests
- [ ] `packages/figma-plugin/src/rasoi.test.ts` still passes (extend it: AppCard slot has only DAC children; BillLineRow instances FILL)
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit, write .agents/handoff/DES-50.md, report with `hc send t1 'DES-50 done: <one line>'`, and stop.
