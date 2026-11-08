# DES-51 handoff

Branch: `copilot/DES-51`

## Changes

- Added the shared `ir.presentationOf` helper in the compiler and switched preview and Figma frame export to use it.
- Added compiler coverage for sheet, modal, mixed push/overlay, and no-incoming-navigation cases.
- Added single-screen sheet/modal frame sizing coverage and overlay-to-push re-export coverage.
- Replaced the duplicated Figma frame gap with one shared constant.

## Validation

- `pnpm test` passed.
- `pnpm lint` passed.
- `pnpm typecheck` passed.
- `pnpm format:check` passed.
- `git diff --check` passed.

## Decisions and open questions

No language or architecture decisions changed. Edits are limited to the files allowed by the DES-51 brief. Cross-review and shared `docs/handoff.md` updates remain with the lead.

## Review

Verdict: changes requested (one blocking acceptance-criteria gap).

### Blocking

- `packages/compiler/src/ir/presentation.test.ts:64`: the mixed push + sheet test replaces the only incoming `ContactSheet` interaction with push. The fixture contains exactly one incoming `go` to that screen, so this tests push-only and would pass an implementation that incorrectly returns the first incoming presentation. Fix: retain the sheet interaction and add a second incoming push interaction; assert `undefined` (ideally exercise both encounter orders). This is the brief's explicit mixed-navigation coverage requirement.

### Non-blocking

None.

### Verification

- Reviewed `git diff main...HEAD`: all eight changed files are allowed; compiler index change is limited to the helper export.
- One `presentationOf` implementation remains in the compiler. Preview and plugin aliases delegate to it; nested children, state effects, and unanimous-presentation behavior are unchanged.
- Single-screen sheet/modal tests meaningfully assert fills, padding, and sizing. The re-export test checks the original frame is updated and regains white fill, safe-area padding, and FIXED vertical sizing.
- Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` passed independently during review. Environment: Node v26.12.0 (repository requests v26.13.0), pnpm 12.16.1.
- No code modified; only this review section was edited.
