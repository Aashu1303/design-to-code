# Handoff: DES-28

Agent: claude   Branch: claude/DES-28

## What changed

- `dac preview [--port n] [path]` (`packages/cli/src/preview.ts`): starts a Vite dev server rooted at `apps/preview` with the `dacLive` plugin, prints the URL.
- `packages/cli/src/live.ts`: `createSession` (compile, keep last good project, mark `stale`) and `dacLive(root)` Vite plugin. It watches `ds/` and `screens/` through Vite's watcher, debounces 15 ms, recompiles with `compile()` and pushes `dac:update` `{ project, diagnostics, stale, compiledAt }` over `server.ws`. New clients send `dac:ready` and get the current state.
- `packages/cli/src/files.ts`: `collect`/`readProject` moved out of `check.ts` so `check` and `preview` share the file collection.
- `apps/preview`: reads only pushed IR. `tokens.ts` now builds CSS vars from the IR token table (`values.light|dark`); DTCG parsing and `sources.ts` (bundled fixtures, file pickers) removed. `cssVar` turns nested token names into `--dac-a-b-c`.
- App: Theme (light/dark), State (via `ir.applyState`) selects; selection `{screen,state,profile,mode}` lives in the URL hash. `ErrorOverlay` shows `file:line:col`, code, message, hint for errors and the last good render stays under it.
- Tests: cli `live.test.ts` (session keeps last good, watcher→push under 500 ms, burst coalescing, ignored files, ready handshake), preview `App.test.tsx` (overlay, last good, theme switch, selection survives recompile and remount), `tokens.test.ts` (IR table, dark, edits).
- Real run: `dac preview` + a websocket client got the initial state, then a push 67 ms after a file write.

## Decisions I made

- Plugin lives in `packages/cli`, not the app: Vite's config loader can't import workspace TypeScript sources (`.js` specifiers), but the CLI runs under tsx. So `apps/preview/vite.config.ts` has no live plugin and `pnpm --filter @dac/preview dev` now runs `dac preview ${DAC_PROJECT:-../../fixtures/listing}` (POSIX shell syntax).
- `@dac/preview` has a devDependency on `@dac/cli` (tests and types). `@dac/cli` gains `vite` (same version as the app). `pnpm-lock.yaml` changed for those two.
- Server keeps the last good project, so a reload during a broken state still renders. Warnings do not open the overlay.
- Selection in the URL hash instead of localStorage: survives reloads and server restarts, shareable.
- Added a State picker (small) since the brief says to keep the state across reloads; richer state/navigation UI is still DES-26/27.
- Preview now imports the `ir` value (for `applyState`), so the compiler is in the browser bundle (~337 kB, 103 kB gzip).

## Open questions

- Plain `vite` in `apps/preview` no longer has the live plugin; only `dac preview` and the `dev` script do.
- No browser screenshot taken; behaviour covered by jsdom tests and the websocket run.

## How to verify

```
pnpm install
pnpm exec dac preview fixtures/listing     # edit fixtures/listing/screens/*.dac and save
pnpm test && pnpm lint && pnpm typecheck && pnpm format:check
```

## Review

Codex, 2026-11-08: reviewed `git diff main...HEAD` against the brief and AGENTS.md. **No blocking findings.**

### Non-blocking

- **N1 — Dependency architecture:** `packages/cli/src/index.ts:8` eagerly imports preview and consequently Vite, even for check/fmt. Vite and its bundler/native dependencies become mandatory CLI install weight. No declared package or TS-reference cycle exists (`preview -> cli -> compiler`), but `packages/cli/src/preview.ts:10` reaches back into the app by repository-relative path, coupling CLI execution to this checkout. Acceptable for the current private workspace; before distribution, lazy-load preview and bundle its assets or extract a preview-server package with a small shared protocol module. The app's CLI dependency is for protocol types/tests and could disappear with that extraction. Vite reasonably reuses the existing app server; a bespoke websocket/static server reduces weight but adds maintenance. The config-loader limitation does not require this ownership structure permanently.
- **N2 — Inherited color conversion gap:** `apps/preview/src/tokens.ts:51` emits `color(lab ...)`, `color(oklch ...)`, and `color(hsl ...)` for valid IR colors lacking an opaque hex fallback. Those spaces require dedicated CSS functions and appropriate channel units. Confirmed all three generated backgrounds are rejected by jsdom CSS parsing. Compiler schemas accept these spaces. This existed in the old DTCG adapter, so defer rather than block DES-28; cover conversion and alpha colors in follow-up tests.
- **N3 — Test hygiene/coverage:** `packages/cli/src/live.test.ts:19` creates fixture copies without removing them; add teardown. The selection test in `apps/preview/src/App.test.tsx` chooses ContactSheet (no states) and conditionally skips state verification. Explicitly choose ListingDetail/saved. Mocked watcher tests should be complemented by a real websocket integration check for releases.

### Verification

- `pnpm test` passed (402 tests, including 63 CLI and 23 preview); lint, typecheck and format:check all passed. Environment limitation: installed Node 26.12.0 differs from `.nvmrc` 26.13.0; that version was not available in the nvm location. pnpm is pinned 12.16.1.
- Started `pnpm exec dac preview --port 5198 <temporary listing copy>` and connected a real Vite HMR websocket using its token and `dac:ready`. Four screens arrived initially. Actual writes reached `dac:update` in **47–144 ms**: broken DAC 137 ms, repaired/edited DAC 106 ms, malformed token JSON 144 ms, repaired/edited dark JSON 112 ms, restorations 94/47 ms. This proves save-to-websocket latency, not browser paint latency.
- Broken DAC and JSON saves set stale, retained deeply equal last-good IR, and reported file:line:column/code/message/hint. Examples: DAC004 at 6:3 and DAC051 at 1:2. Repairs cleared diagnostics.
- Rendered websocket-delivered IR through App in jsdom with ListingDetail/saved/android-compact/dark selected. Screen, actual saved state, device and theme survived rerender and remount; viewport stayed 360px. The edited dark IR token `#123456` became the viewport's `--dac-color-background`. Existing overlay tests passed. Scripted DOM verification, not a browser screenshot/paint measurement.
- Rule 4 satisfied: browser reads pushed IR and uses the IR state helper; raw project/DTCG reads remain server-side. Browser DTCG parsing was removed.
- `pnpm --filter @dac/preview dev` invokes the same command with the listing default. Its sandboxed bind was denied; the authorized preview command above successfully exercised the server implementation.
- SIGTERM to the exact preview listener PID produced exit 0; lsof confirmed port 5198 closed. Reviewer scripts, temporary fixture copy and check logs deleted. No source/fixture edits or other agents.
