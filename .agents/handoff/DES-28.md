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
