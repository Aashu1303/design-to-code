# DES-39 handoff: whole-flow Figma export with prototype links

Branch `claude/DES-39`. Touched only `packages/figma-plugin/**`.

## What changed
- `frames.ts`: `buildFrames` split into `buildFrameJobs` (one job per frame: name, profile, elements, position, plugin data, optional `existing` frame). Existing frames build into a staging frame first and swap contents after success, so a failed build leaves the old frame intact. `buildFrames` behaviour and snapshot unchanged.
- `flow.ts` (new): `flowOrder`, `buildFlow(api, page, bundle, {start?, force?}, variables)`.
  - Frames per screen/variant/named state per targeted profile, `Screen / state · profile`; row per profile, columns by BFS from start (default: first screen no `go` targets); states follow their screen.
  - Reactions on the element node (found via `dacId` plugin data): tap→ON_CLICK, longpress→ON_PRESS (closest Figma trigger), go→NAVIGATE, sheet/modal→OVERLAY, back→BACK, state→NAVIGATE to state frame. Writes skipped when reactions already equal.
  - Flow starting point per profile on the start screen; other starting points kept.
  - Re-export: frames keyed by plugin data `dacFlow/dacScreen/dacState/dacProfile`, content `dacHash` (spans excluded). Unchanged frames untouched; changed frames keep node and position; new frames go after the row's existing ones; frames no longer wanted are removed and reported; frames without `dacFlow` never touched; duplicated flow frames warned and left.
- `main.ts`/`ui.ts`/`ui.html`: "Export whole flow" button, optional start screen, result summary (created/updated/unchanged/removed/links).
- README: flow section, trigger table, how to play the listing flow.
- Tests: `flow.test.ts` (11, fake Figma models reactions validation, top-level destinations, flow starting points, overlay position incl. read-only), main-thread flow test.

## Decisions / open questions
- `overlayPositionType` is typed read-only in the plugin typings. Plugin tries to set it (sheet = BOTTOM_CENTER, else CENTER); if Figma refuses it warns once to set it by hand. Needs real-Figma check.
- Sheet frames are full viewport, so a sheet covers the base screen.
- Hash covers IR tree, profile, tokens and mapping, not library state; `force: true` rebuilds.
- Committed `fixtures/listing.bundle.json` has only ContactSheet and ListingDetail; README tells users to export the whole listing for the full flow. `pnpm sample` did not change it.
- Not smoke-tested in real Figma (needs human).

## Verify
`pnpm test && pnpm lint && pnpm typecheck && pnpm format:check` all pass (an earlier full `pnpm test` run showed SIGKILLs in history/lsp from resource pressure; rerun was clean).

## Review
(pending, Codex)
