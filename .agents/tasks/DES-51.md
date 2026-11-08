# DES-51: Share overlay presentation rule; overlay export tests

Assignee: copilot   Reviewer: codex
Branch: copilot/DES-51   Worktree: ../design-to-code-copilot-DES-51

## Goal
Follow-ups from the DES-50 review (`.agents/handoff/DES-50.md`, Non-blocking 1, 2, 3, 6):
1. `presentationOf(project, screenName)` (a screen is a sheet/modal when every `go` to it uses that presentation) exists twice: `apps/preview/src/project.ts` and `packages/figma-plugin/src/frames.ts`. Move one implementation into `@dac/compiler` as an IR helper (new file `packages/compiler/src/ir/presentation.ts`, exported from the IR helpers the same way `applyState` is), with unit tests, and make both the preview and the plugin import it. Behaviour must not change.
2. Add a `frames.test.ts` case: single-screen `buildFrames` export of a sheet screen and a modal screen gives `fills == []`, zero padding, HUG vertical (and HUG horizontal for the modal).
3. Add a re-export test next to the flow overlay test: a screen that was exported as a sheet, then changes to a push navigation, regains the white fill, safe-area padding and FIXED viewport height.
4. Replace the duplicated `80` gap in `frames.ts` (`pageRight` and `buildFrames`) with one shared constant.

## Allowed files
- packages/compiler/src/ir/presentation.ts (new), its test, and the one export line in the compiler's IR index
- apps/preview/src/project.ts (and its test) to import the shared helper
- packages/figma-plugin/src/frames.ts, frames.test.ts, flow.test.ts
- .agents/handoff/DES-51.md

Another worker (DES-49) is editing other compiler files at the same time: do not touch anything else in packages/compiler. Do not touch examples/.

## Acceptance criteria
- [ ] One `presentationOf` implementation in the compiler, used by preview and plugin; unit tests for sheet, modal, mixed (push + sheet = push) and no incoming `go`
- [ ] New single-screen overlay and overlay-to-push re-export tests
- [ ] Single gap constant
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit, write .agents/handoff/DES-51.md, report with `hc send t1 'DES-51 done: <one line>'`, and stop.
