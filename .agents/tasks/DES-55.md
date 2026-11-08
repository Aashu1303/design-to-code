# DES-55: Preview fixes from the Rasoi QA run

Assignee: claude   Reviewer: codex
Branch: claude/DES-55   Worktree: ../design-to-code-claude-DES-55

## Goal
Fix the preview bugs Antigravity found (`.agents/qa/DES-48.md`, screenshots in `.agents/qa/DES-48/`). Read the report first; it has exact file:line references.

Blocking:
1. **Dark theme has no effect on Rasoi.** The viewport uses `--dac-color-background` (Rasoi has `surface`, `onSurface`, `outline`), the scale wrapper reads the variable outside the element where the theme is spread, and placeholders hardcode their colours. Resolve the screen background from `color.background`, else `color.surface`; text from `color.foreground`/`onSurface`; borders from `color.border`/`outline`; fall back to the current defaults. Placeholders must stay legible in dark mode. Test with Rasoi light and dark.
2. **Auto-entering comparison on load.** Only enter comparison when the user asked (URL has `before`/`after`, or they clicked Compare / a history entry). Uncommitted or untracked changes must never replace the live preview.
3. **Comparison dead ends.** A screen that did not exist in the "before" revision must show the after frame with an empty "did not exist" before frame, and `Close comparison` must always render. Picking a screen in the sidebar exits comparison.

Non-blocking (do them): 4 Profile selector must not depend on git availability; 5 state picker: no redundant base-screen option, and `default` on a screen variant returns to the base screen; 6 comparison change list shows readable text (reuse the diff text formatter) not raw JSON; 7 clean working tree shows "No changes" and Before/After labels; 8 placeholder labels break at `.`/spaces before mid-word (e.g. render the component type and the text hint as separate lines).

## Allowed files
apps/preview/** , .agents/handoff/DES-55.md

## Acceptance criteria
- [ ] Each item has a test (testing-library) reproducing the bug first
- [ ] Rasoi dark mode visibly dark (headless Chrome screenshot of Pantry light and dark in the handoff)
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit, write .agents/handoff/DES-55.md, report with `hc send t1 'DES-55 done: <one line>'`, and stop.
