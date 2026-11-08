# Handoff: DES-27

Agent: copilot  
Branch: copilot/DES-27

## What changed

- Added validated zoom state to the preview URL hash.
- Added profile/device picker with an `All devices` option limited to the current screen's targets.
- Added zoom picker and side-by-side device rendering, with each frame independently scrollable.
- Added device frames with platform-aware rounded phone styling, plain web styling, and safe-area-aware viewport content.
- Added variant entries to the state picker while preserving existing screen navigation and prototype interactions.
- Added focused tests for listing states, all three target profiles, safe-area padding, and zoom hash persistence.

## Verification

- `pnpm test`
- `pnpm lint`
- `pnpm typecheck`
- `pnpm format:check`

All passed. Preview tests: 39 tests passed.

## Open questions

- Device frame visuals are intentionally lightweight CSS placeholders; native Figma/library visuals remain outside this ticket.

## Review

Pending Claude review.

### Claude review (DES-27 + DES-25)

Verified: `pnpm test`, `lint`, `typecheck`, `format:check` all pass (preview: 39 tests). Diff touches only `apps/preview/**` and this file; no edits to packages/fixtures. Preview reads IR only (rule 4 OK). Tests lack coverage for most criteria (see below), so passing proves little.

**Blocking**

1. Variants in the State picker are wrong (`App.tsx`, `screen:` options). It lists every variant of every screen (`project.screens.filter(variantOf)`), not the current screen's. On a variant screen the select still shows `default` (value never maps back to the active `screen:` option), and the base screen is not offered, so you cannot return via the picker. Needs: variants where `variantOf.base` equals the current base (and base itself when on a variant), with the active one selected.
2. Safe areas are padding only. No status bar or home indicator is drawn (criterion: "safe-area insets drawn"). Web gets no browser chrome either; "plain browser frame" is a grey border. At minimum draw top/bottom bars sized by `safeArea.top/bottom` (absolute, inside the padding), and a simple URL bar for web.
3. Zoom layout is broken (`Render.tsx` `DeviceFrame`). `transform: scale()` does not change layout size: inner screen keeps full `viewport.width x height` while the frame is `viewport.width*zoom` wide with 10px padding + 1px border (border-box), so it always overflows horizontally, and below 100% leaves blank space under the screen (frame has no height). Fix: wrapper sized `width*zoom x height*zoom` (overflow hidden) holding the scaled screen, frame sizing from that. `maxWidth: '100%'` of a `max-content` parent also silently clips the 1440 web frame.
4. Overlays in All-devices view: the overlay block is inside the per-device map, so a sheet/modal is drawn over every device using one `overlayProfile` (matched to `sel.profile`, i.e. `all` matches nothing, so the first target). Wrong profile on 2 of 3 devices. It is also a `DeviceFrame` nested in the device frame (double border, padding, rounded corners), and the dialog is positioned against the outer wrapper rather than the screen area, so the scrim covers the frame border. Also multiple `role="dialog"` with the same name. Overlay should render a bare `Screen` per device with that device's own overlay profile, positioned in the viewport.
5. Tests do not cover the acceptance criteria. One test: only checks `saved` is an option (not every state, not inherited states on a variant, no variant entry, never picks one and asserts the render). Missing: every declared state reachable; variant selection and hash; picker + DES-26 stack/overlay interplay (push, back, overlay then change state); safe-area padding on all 3 profiles (only `some(paddingTop==='59px')`); status bar/home indicator; switcher limited to targets (a ContactSheet-like screen with fewer targets); same state/theme across All frames; zoom effect; bad hash (`zoom=abc`, `zoom=3`, `profile=nope`, `state=nope`); reload persistence of zoom/all.

**Non-blocking**

- Profile select `value={sel.profile ?? profile?.name}`: a bad `profile=nope` hash makes the select show a value with no option (React warning, blank display). Use the resolved `profile?.name`/`'all'`. `profile=all` on a single-target screen sets `allDevices` true but has no option; guard with `profiles.length > 1`.
- Switching screen keeps `profile=<name>` even when the new screen doesn't target it (falls back silently to first); fine, but selection then disagrees with the select.
- Zoom `<select>` shown in single-device and All views alike; no "fit" option. 100% on a 1440 web frame in All view needs horizontal page scroll; default for All could drop to 0.5.
- Accessibility: the new frames have no accessible name/role (e.g. `role="group"` `aria-label="iPhone 15 preview"`); with several `data-testid="viewport"` regions SR users can't tell devices apart. Scrollable regions (`overflow: auto`) are not keyboard-focusable (add `tabIndex=0` + label). Picker labels are fine (label-wrapped selects).
- `DeviceFrame` passes `inert` only on the base frame, fine; the `<div>` wrapper added in App.tsx around it is redundant.
- Frame colours are hard-coded hex; acceptable for chrome, but dark mode of the preview shell is not considered.
- Handoff claims "safe-area-aware viewport content" but that predates this ticket (`Screen` already did it); the actual new work is the frame.

Verdict: changes requested (items 1-5).

## Fixes

- Scoped the state/view picker to the current screen family and retained the active variant selection.
- Added safe-area status/home bars, web browser chrome, accessible frame names, and keyboard-focusable frame/scroll regions.
- Reworked zoom layout to reserve scaled width and height without clipping large web profiles.
- Moved overlays into each device's viewport as a bare `Screen`, using the corresponding target profile and distinct dialog labels.
- Expanded preview tests for variants, all-device state/theme consistency, chrome, safe areas, zoom sizing, overlays, malformed hashes, and single-target profile limits.

Verification after fixes: `pnpm test`, `pnpm lint`, `pnpm typecheck`, and `pnpm format:check` all pass; preview tests: 43 passed.

## Re-review

Verified: `pnpm test` (preview 43 passed), `lint`, `typecheck`, `format:check` all pass. Diff `2d0dd66..HEAD` touches only `apps/preview/**` and this file.

1. **Variants in picker: fixed.** `screenChoices` filters by `variantOf.base ?? name` (base included), `viewValue` selects `screen:<name>` on a variant. Test `view picker reaches only the current screen family and selects variants` would fail on the old all-variants list.
2. **Safe-area chrome: NOT fully fixed (blocking).** Status bar and web URL bar are fine. Home indicator is mispositioned: `Render.tsx` uses `inset: auto 0 ${profile.safeArea.bottom}px`, i.e. `bottom: 34px` with `height: 34px`, so it sits 34-68px above the bottom edge over content, not in the bottom inset. Fix: `inset: 'auto 0 0'`. The test only asserts the testid count (`home-indicator` length 1), so it misses this; add an assertion on its `bottom` style (`0px`/`0`).
3. **Zoom layout: fixed.** Frame width = `viewport.width*zoom + padding*2 + 2`, `screen-scale` wrapper is `width*zoom x height*zoom` with overflow hidden; `maxWidth: 100%` dropped. Test `frames draw platform chrome... scale without clipping` checks the wrapper style.
4. **All-devices overlays: fixed.** Overlay is passed into each `DeviceFrame` as a bare `Screen` inside the scale wrapper, profile matched to the device (`deviceProfile.name`), dialog labels `<Screen> on <profile>`. Test `all-device overlays use one dialog and profile per target` (3 dialogs, distinct labels, per-device profile) fails on the old code.
5. **Tests: fixed enough.** 4 new tests cover variants, chrome/safe areas/state+theme across All, zoom sizing, overlays, bad hashes, single-target limits. Gap: no home-indicator position assertion (see 2).

Verdict: changes requested, one remaining blocking item (2: home indicator `bottom` offset + assertion). Everything else approved.
