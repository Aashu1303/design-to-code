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
(pending, Codex)
