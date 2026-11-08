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
