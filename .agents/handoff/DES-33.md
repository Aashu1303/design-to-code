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

Reviewer: claude (Sonnet), findings recorded by the lead. Scope clean: only allowed files touched. `pnpm test`, `lint`, `typecheck`, `format:check` pass. Exercised a real server (temp git repo, fixtures/listing in a subfolder, 3 commits + an uncommitted edit).

### Blocking

1. **History click compares backwards.** `App.tsx` sets `before: entry.hash, after: entry.parent ?? 'WORKTREE'`. Before must be the parent and after the commit; reproduced on a "bigger gap" commit (md -> lg) which showed `lg -> md`, so marks and the change list are inverted. A root commit (no parent) must compare against the empty project, not WORKTREE: add a URL form for it (e.g. `ROOT`), the server already supports `repo.at(undefined)`.
2. **Missing tests** (one of four criteria covered):
   - server endpoints with a temp git repo (history, revision, diff, WORKTREE vs HEAD, non-git 404, bad revision 400)
   - history panel (render, disabled non-compiling entries, click sets hash)
   - before/after in the URL hash (`readSelection`/`writeSelection` round trip)
   - highlight mapping (`marksFor`: added/removed/changed/moved, beforeElementId, priority); export it or move it to a module

### Non-blocking

- Endpoint security OK: bad revisions (`nope`, `--output=...`, `--help`, `HEAD:../../etc/passwd`) -> 400; traversal in `screen` -> empty; non-git -> 404 `{available:false}`.
- Non-git: hide the History panel (spec) instead of showing it with a live "Compare working tree" button.
- Use the same `theme` on both frames (brief), not `themeFromTokens(before.tokens)`.
- Change-list click uses `document.querySelector('[data-id=...]')`, which hits the before frame; scope to the after frame.
- Only `prop-changed` entries are listed/clickable; list added/removed/moved too.
- `/__dac/diff` returns 200 with `changes: []` when a side fails to compile and `/__dac/revision` returns diagnostics as 200; show the diagnostics in the UI.
- Outline colour logic is duplicated (Render.tsx twice + a CSS block in App.tsx); use one map.

## Fixes

- Corrected history selection to compare parent → selected commit, using `ROOT` for root commits.
- Added endpoint, history-panel, URL-selection, and `marksFor` coverage, with `marksFor` exported for focused testing.
- Added non-git history hiding, shared comparison theming, after-frame-scoped scrolling, all change kinds in the change list, diagnostic display for failed revisions, and centralized diff colors.
