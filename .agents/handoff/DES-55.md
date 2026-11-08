# DES-55 handoff: preview fixes from the Rasoi QA run

Branch `claude/DES-55`. Touched only `apps/preview/**` (plus this file and the screenshots).

## What changed
1. **Dark theme**: `surface` in `tokens.ts` resolves background (`background` → `surface` → `#fff`), text (`foreground` → `onSurface`) and border (`border` → `outline`) through nested CSS var fallbacks. Used by the viewport, the divider and placeholders. The scale wrapper in `DeviceFrame` now spreads the theme itself, so its variable resolves.
2. **No auto comparison**: comparison mode is on only when the URL has `before`/`after` (Compare button and history entries set them). The diff is only fetched then.
3. **Dead ends**: `ComparisonView` always renders `Close comparison`; a screen missing on either side gets a "did not exist in the before/after revision" placeholder next to the real frame (no more fallback to `screens[0]`). Picking a screen in the sidebar clears `before`/`after`.
4. Profile selector no longer depends on git. The History section (including Compare working tree) is now hidden when git is unavailable.
5. State picker lists `default`, the states and the screen *variants* only; `default` on a variant goes to its base screen.
6. Change list uses `formatDiffText([change])`.
7. "No changes" notice and Before/After labels.
8. Placeholder: type on one line (`<wbr>` after dots, `break-word`), text hint on its own line.

## Tests (all failed before the fix)
`App.test.tsx`: no auto-compare, missing-before frame + close, sidebar exits comparison, profile without git, state picker, readable change list + clean tree, Rasoi dark (real `examples/rasoi` via new `rasoi()` in `test-project.ts`). `Render.test.tsx`: placeholder colours and label break. One existing test updated (the base `screen:` option is gone).

`pnpm test`, `lint`, `typecheck`, `format:check` pass.

## Screenshots (headless Chrome, `dac preview examples/rasoi`)
`.agents/handoff/DES-55/pantry-light.png`, `.agents/handoff/DES-55/pantry-dark.png`. Dark: viewport `#17130F`, placeholder text and dashed borders legible.

## Open / notes
- Hiding History when git is unavailable was my call (the QA report only flagged the mismatch).
- Placeholder colour fallbacks stay on the old defaults when a DS has neither token name.

## Review
Codex cross-review, 2026-11-09. **Verdict: changes requested.** Reviewed `git diff main...HEAD`; no code modified.

### Blocking
1. **Comparison failures still lack Close and can crash the app.** `apps/preview/src/App.tsx:372`, `apps/preview/src/App.tsx:553`: Close exists only inside the successful ComparisonView. A non-OK/rejected diff request leaves comparison revisions in the URL without Close. When WORKTREE fails compilation, `packages/cli/src/live.ts:137` returns truthy result wrappers in before/after (`{ ok, project/diagnostics }`), not projects. App passes them to ComparisonView and `before.screens.find` throws. Reproduce by introducing an unknown component then clicking Compare working tree. Isolated HEAD tests reproduced both failures. **Fix:** validate/normalize error responses and show the diagnostic; render Close outside success-only content, including loading/request errors. Add tests with the actual compile-failure response and a rejected/non-OK request, checking Close restores live preview.
2. **Listing dark placeholders remain low contrast.** `apps/preview/src/tokens.ts:13`, `apps/preview/src/Render.tsx:223`: the actual listing fixture has neither foreground nor onSurface, so text falls back to #4a5568 on dark background #0F1217 (about 2.49:1 contrast at 11px). The existing listing theme test only checks background variable changes. **Fix:** use a legible mode-aware text fallback when both text tokens are absent, preserving explicit foreground/onSurface precedence. Test real listing dark placeholders and background/foreground/border precedence using a fixture with those roles.

### Non-blocking
- No additional findings.

### Verification
- Full `pnpm test` (984 tests), `pnpm lint`, `pnpm typecheck`, `pnpm format:check` passed. Installed Node is 26.12.0, pnpm 12.16.1; the required Node 26.13.0 is unavailable locally, so that exact runtime was not verified.
- Isolated main copy with only the branch App/Render tests and test-project helper overlaid: all eight new tests fail; the updated existing state-picker test also fails (9 failed, 24 passed). No production files in this worktree were changed.
- Success paths cover explicit-only comparison, missing-before frame, sidebar exit, Profile without git, variant/default selection, readable changes, clean comparison labels, and placeholder break opportunities. QA item 9 (compiler suggestions) belongs to DES-56, outside this brief.
- Existing prototype navigation, DES-52 part-button/longpress isolation, and zoom/device tests pass; handlers and zoom calculations are unchanged.
- Rasoi token roles resolve to dark surface #17130F / onSurface #ECE1D6 / outline #9C9080; supplied dark screenshot is legible. Token-role fallback precedence is correct; listing legibility remains blocking item 2.
- Additional tests in an isolated HEAD copy under /tmp reproduced the absent Close on request failure and the uncaught TypeError with the real compile-failure response. These temporary tests were not added to this worktree.

## Fixes
Addressing the Codex review (both blocking items), each with a test that failed first:

1. **Comparison failures.** `apps/preview/src/App.tsx`: the diff response is normalized (`normalizeComparison`); `{ ok, project|diagnostics }` wrappers and non-OK/rejected requests become an error state instead of reaching `ComparisonView`. Whenever comparison is requested but not ready (loading, error, compile failure) the main pane renders `Close comparison` plus the diagnostic text. Tests: compile-failure response shows the diagnostic and Close restores the live preview; failed request still offers Close.
2. **Listing dark placeholders.** `App.tsx` adds `--dac-text-fallback` to the theme (`#c9d1dc` dark, `#4a5568` light); `tokens.ts` `surface.text` falls back `foreground` → `onSurface` → `--dac-text-fallback`, so explicit tokens keep precedence. Test: listing dark mode sets a non-default fallback.
3. No non-blocking findings.

Verified: `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass.
