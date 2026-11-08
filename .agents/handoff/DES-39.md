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

Reviewer: Codex · 2026-11-08 · Verdict: **changes requested**. Reviewed `git diff main...HEAD`, brief, decision 0006, DES-38/44 handoffs, installed typings and official Figma docs. No agents started; implementation unchanged.

### Blocking

1. **Unsupported overlay positioning** (`packages/figma-plugin/src/flow.ts:331-350`). The installed typings really declare destination `overlayPositionType`, `overlayBackground` and `overlayBackgroundInteraction` readonly. Casting away readonly does not create a setter, so the export cannot guarantee bottom sheets. Reused modal destinations with another position fail silently because the catch only warns for non-CENTER requests. The Plugin API documents no setter for these properties. Supported configuration is on the destination in Figma's Prototype UI, or reuse/clone an already configured frame. `overlayRelativePosition` only applies to OVERLAY with a MANUAL destination and is relative to the triggering node; it cannot select bottom/centre positioning. Do not invent overlay settings on NODE actions. Remove speculative writes; use a verified configured-frame workflow or have the lead explicitly resolve the acceptance limitation. Report all mismatched destinations, including modals, rather than only one sheet. Sources: [destination properties](https://developers.figma.com/docs/plugins/api/node-properties/#overlaypositiontype), [Action](https://developers.figma.com/docs/plugins/api/Action/).

2. **Raw reaction comparison breaks real-Figma idempotence** (`flow.ts:321-326`). Figma's documented reaction readback includes both deprecated `action` and `actions`; authored `want` contains only `actions`. Raw JSON equality therefore rewrites semantically identical reactions on unchanged re-export, also depending on property order and default normalization. The fake stores the exact input object (`flow.test.ts:91`), masking this. Compare normalized semantic triggers/actions, accepting legacy `action` and normalizing defaults. Add Figma-shaped readback and assert zero writes on second export. Source: [official returned-output example](https://developers.figma.com/docs/plugins/api/Action/#set_variable_mode-action).

3. **Global hashes rebuild unrelated screens** (`flow.ts:43-53`). Every frame hashes the complete token table and mapping. Editing a mapping used by one screen, or an unused token, dirties all frames and replaces unrelated children/instance overrides. This violates only-affected-frames acceptance. Hash actual per-frame dependencies, including nested references/slots and background tokens. Test an exclusive mapping/token change with unrelated child identity preserved, and an unused-entry addition with no updates.

4. **Fake API validation and instance integration are insufficient** (`flow.test.ts:76-128`). The fake accepts empty actions and arbitrary trigger strings, does not validate transition shape or MANUAL overlay offset constraints, normally makes overlay positioning writable, and accepts any live node on any page as a flow start. It rejects valid SWAP actions instead of modelling the relevant NODE navigation set. All imports throw offline, so flow tests exercise placeholders only; there is no successful library-instance/slot test proving reactions on the identified instance or preserving inherited/nested library interactions. Reuse/extend DES-38/44's library fake, enforce readonly settings and documented validation, normalize realistic readback, and test linked instances plus editable slots through unchanged/edited re-export. Sources: [Reaction nonempty actions requirement](https://developers.figma.com/docs/plugins/api/Reaction/), [instance reaction support](https://developers.figma.com/docs/plugins/api/InstanceNode/).

### Non-blocking

5. **State navigation follows the brief but changes history/overlay context.** State/default frames resolve correctly. NAVIGATE adds history and closes overlays, so toggling state inside an overlay leaves it; back can revisit prior states. SWAP avoids adding history and replaces an overlay, but adopting it would change the explicit brief and needs a product decision. BACK is correctly `{ type: 'BACK' }`, not NODE/navigation BACK. ON_CLICK and ON_PRESS are valid; ON_HOVER is separate. ON_PRESS is temporary while pressing and reverts on release, so retain the documented approximation. Sources: [Action semantics](https://developers.figma.com/docs/plugins/api/Action/), [Trigger semantics](https://developers.figma.com/docs/plugins/api/Trigger/).

6. **Use exported `ir.applyState`** rather than duplicating its reducer (`flow.ts:75-91`). Behavior currently matches; sharing the contract helper prevents drift.

### Verification / limits

- `pnpm test`: **607 tests passed**, including 61 plugin tests. `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm --filter @dac/figma-plugin build`, `git diff --check`: passed. Available Node is **26.12.0**, versus pinned **26.13.0**; pnpm is pinned **12.16.1**. No runtime/install changes made.
- Initial BFS navigation order, adjacent state frames, profile rows, start selection, plugin-data identity, retained frame nodes/positions, removed-frame reporting and no new duplicates on ordinary repeats are implemented and covered by existing fake tests. New screens append after existing placements. Already duplicated tagged frames are warned and retained rather than reconciled.
- `setReactionsAsync` is correctly awaited under dynamic-page. NODE/NAVIGATE, NODE/OVERLAY and BACK shapes are valid. Overlay settings belong to destination frames. Start points reference the exported default start frame per targeted profile and preserve unrelated starts.
- No real Figma desktop execution. Passing fake tests do not establish overlay positioning, real-runtime readback idempotence or successful DES-38/44 integration.


## Fixes (2026-11-08, after review)

1. **Overlay position**: all writes removed. `FlowReport.overlays` lists every sheet/modal destination (both entries when a frame is used both ways) and `overlayTodo` turns the mismatched ones into "Set Overlay position of ... once; re-export keeps it" lines in the plugin result. README documents the one-time step. Test: the fake's overlay settings are getter-only (assigning throws), a manually set position and background survive an unchanged and a rebuilding re-export.
2. **Reaction comparison**: semantic compare (trigger, actions or legacy `action`, destination, navigation, transition, overlay offset). The fake now reads back Figma-shaped reactions (legacy `action` plus `actions`, defaults filled); a second export does zero reaction writes and zero flow-starting-point writes. A retargeted link is repaired. Reactions the library put on instances are only cleared if we wrote them (`dacReactions` plugin data).
3. **Per-frame hashing**: hash covers the frame's tree, profile, referenced tokens (+ background/border) and mappings of native components it uses. Tests: a mapping used by some screens rebuilds only their frames (other frames keep child identity); a used token rebuilds only its frames; an unused token adds no update.
4. **Fake and integration**: new shared `src/figma-fake.ts` (moved from `frames.test.ts`, DES-38/44 library fake included). Reactions need nonempty actions, valid trigger/navigation (SWAP allowed), transition shape, top-level attached destination, `overlayRelativePosition` only with OVERLAY; flow start must be a frame on the page; overlay settings read-only. Flow tests now also run with the real library fake: reactions on instances and on instances inside an editable Sheet slot, library-owned reactions preserved through unchanged and unrelated-edit re-exports, an edit to the sheet screen rebuilds and relinks while links into it stay valid.
5. **State NAVIGATE**: kept per brief; history/overlay behaviour noted in README.
6. **`ir.applyState`** used for state trees.

Verify: `pnpm test` (compiler lexer timing test `bad-character lines stay within a linear scanning budget` failed once in the parallel full run and passes alone; not touched), lint, typecheck, format:check, plugin build all pass; plugin has 68 tests.
