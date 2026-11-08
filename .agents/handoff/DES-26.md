# Handoff: DES-26

Agent: opencode   Branch: opencode/DES-26

## What changed

Only `apps/preview/src/**` (App, Render, selection, layout, test-ir helpers) plus tests. No `packages/**` or `fixtures/**` touched.

- `selection.ts`: `Selection` now carries the navigation history: `stack` (entries below the current screen, each `Screen[.variant]` or `Screen[.variant]@state`), `overlay` (`{ name, presentation: 'sheet'|'modal', state? }`), and `proto` (prototype mode, default on). The hash is serialized by hand so `/`, `,`, `@` in the values stay readable (`#stack=ListingList&screen=ListingDetail&state=saved&overlay=sheet/ContactSheet&profile=…&mode=…`); `proto=0` appears when prototype mode is off. The old hash shape (`screen=…&state=…&profile=…&mode=…`) round-trips unchanged.
- `App.tsx`:
  - Every prototype move is a history entry: `go`/open-a-sheet/`state` push (new hash with the old screen appended to `stack`), `back` closes the overlay first, else pops the stack, else is a no-op (spec 6). The sidebar's Screens/State/Profile/Theme pickers still replace, so they don't pollute history.
  - A `popstate` listener re-reads the hash, so browser back/forward replay prototype moves. Tests exercise a real `history.back()` traversal in jsdom.
  - Overlay rendering: a scrim over the frame; the presented screen gets its own `Screen` (viewport, profile, theme; the selected profile when the overlay targets it, else its first target). Sheet sits at the bottom, modal is centered. The overlay screen is reached with `project.screens` — variants like `ListingDetail.empty` included.
  - The runner is scoped per screen (`run(x, owner)`): a `state` action fired from inside an overlay applies to the presented screen (encoded `overlay=sheet/X@state`) and resets with `state default`; otherwise it applies to the current top screen via `ir.applyState` (rule 4: the IR only, same as before).
  - "Prototype mode" checkbox in the sidebar; off = elements render plain (no handlers, no pointer cursor) for inspection.
- `Render.tsx`: `Screen`/`Node`/`Placeholder` take `proto` + `run`. Elements with interactions in prototype mode get a `dac-act` class (`cursor: pointer`, hover ring, pressed tint via a small injected `<style>`; jsdom gets `className`). `on tap` fires on click; `on longpress` fires 500 ms after `pointerdown` (cancels on up/leave/cancel) and also right-click/contextmenu, suppressed once the timer already fired. `[data-screen]`/`[data-state]` on the frame for tests and debugging.
- `layout.ts`: `snaps()` now also accepts `overflow: scroll` (vertical) so `overflow: scroll` + `snap: true` snaps like a pager; `scrollStyle()` extracted and applied to native placeholders too — so `ImagePager` (`scroll: horizontal`, `snap: true`) scrolls with `scroll-snap-type: x mandatory` in the preview, beyond primitives.
- `test-ir.ts`: `el()` gained an optional `interactions` param, `screen()` gained `name`/`states`, for synthetic nav projects.
- `Nav.test.tsx` (new, 11 tests): push/pop, sheet demo (ContactSheet opens over ListingDetail, cancel closes), modal demo, `go` to a screen variant (synthetic + the listing's `ListingDetail.empty`, asserting the empty-state body replaces the attributes rows), `state saved` / `state default` on the listing, longpress timer + suppression, prototype-mode toggle disables interactions, reload persistence of stack/overlay/state/profile/theme, real browser-back pop, interaction styling, and scroll/snap on the native pager and an `overflow: scroll`+`snap` list.

## Decisions I made

- The stack entries store the top screen under a `Screen[.variant]@state` encoding with `@` for the state (not `.`), since screen names themselves contain `.` (variants).
- "Browser back/forward work" = every action is a `pushState` and `popstate` re-syncs; the `back` *action* uses `replaceState` (no history growth) — browser-back after a tap undoes the tap, which is consistent either way.
- `back` with an empty stack (fresh reload of a deep link) is a no-op instead of leaving the app.
- Longpress: 500 ms timer + contextmenu fallback. Real mobile touch already fires contextmenu on long-press; the timer gives trackpad/mouse a path.
- Scrim is inert (no tap-to-dismiss) since the spec's actions are closed; dismissal only via `back`.
- `snaps()`/`scrollStyle` change also affects native placeholders (DES-24 scope was primitives only); the fixture's `ImagePager` now actually scrolls/snap-paginates.

## Open questions

- No real-browser screenshot taken (same as DES-28); behaviour is jsdom-covered. A human smoke run `pnpm exec dac preview fixtures/listing` is cheap since the demo criteria map 1:1 to tests.
- Hover/press highlight uses a static injected stylesheet; if the app later moves to a real CSS file, move those three rules there.
- Scrim look (flat `rgba(0,0,0,.42)`) and sheet panel composition are placeholder-level until DS components get real visuals (DES-24/Figma).

## How to verify

```
pnpm install
pnpm --filter @dac/preview test        # 34 tests, 11 new in Nav.test.tsx
pnpm test && pnpm lint && pnpm typecheck && pnpm format:check   # all pass
pnpm exec dac preview fixtures/listing  # tap "Contact owner" → sheet; heart → saved state; rows → detail
```

Commits: `cec4be5` (selection + layout groundwork), `ce5bbd2` (interactions + App), `09b160e` (tests + format).

## Review

Reviewer: Claude. Rule 4 holds (IR only, `ir.applyState`). Action semantics, stack/overlay model and hash round-trip are sound.

Blocking:
- Stale/hand-edited `overlay=sheet/X@bogus` hash reached `ir.applyState` with an unknown state, which throws, so the preview crashed. Base screen state was validated, overlay state was not.
- Nested interactive elements: a tap bubbled, so outer and inner actions both ran (last stale `update` wins). Innermost must win.
- No keyboard access: interactive `div`s had no role/tabIndex/key handling; with a scrim, Tab still reached the base screen behind a sheet/modal; no Escape.
- `overflow: scroll` + `snap` on a horizontal scroller overwrote `scrollSnapType` x with y.

Non-blocking:
- Overlay ownership of `state` actions was decided by screen name, wrong when a screen presents itself as a sheet.
- `back` used replaceState, leaving duplicate history entries (dead browser-back press).
- Right-click held 500 ms re-fired longpress (timer not cleared on contextmenu); `doPush` stayed set after a no-op update; empty entries in `stack=,,` survived parsing.
- `useInteractions` called after an early return in `Node` (hooks order).
- Open: sheet panel is a full-viewport Screen, so tall sheets cover the base; scrim not tap-to-dismiss (documented decision).

## Fixes

All in `apps/preview/src`, 4 new tests (38 total), test/lint/typecheck/format:check pass.
- Overlay state validated against the overlay screen; unknown state renders default.
- `run(x, inOverlay)` flag replaces name matching.
- Taps/pointerdown/contextmenu `stopPropagation` (innermost wins); contextmenu clears the longpress timer.
- Interactive elements: `role="button"`, `tabIndex=0`, Enter/Space run tap (own target only), ContextMenu key reaches longpress, `:focus-visible` ring.
- Overlay: `role="dialog" aria-modal`, base screen wrapped `inert`, Escape closes.
- `back` now pushes history (browser-back after it returns to the previous view); `doPush` always reset.
- Hash: empty stack entries dropped. Snap: `overflow: scroll` no longer overrides an existing `scrollSnapType`. Hook moved above the early return.
- Tests: bad/stale hashes, back history entry, nested taps, keyboard/Escape/inert.
