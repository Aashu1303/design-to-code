# DES-33 handoff

## What changed

- Added preview-server JSON endpoints for git screen history, compiled revisions, and semantic diffs. The endpoints use `@dac/history`, support `HEAD` versus the working tree, and return a non-fatal unavailable response outside a git repository.
- Added a history panel and revision comparison flow to the preview. Revision choices and the active comparison are persisted in the URL hash.
- Added side-by-side device rendering with added, removed, changed, and moved element highlighting, a legend, and clickable property-change entries.
- Added a focused render test for diff highlight mapping.

## Verification

Passed: `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`.

## Open questions

- The history/diff middleware is covered by the existing live-server test harness only for compilation events; a real HTTP temporary-git-repository endpoint test would be a useful follow-up.

## Review

Pending reviewer.
