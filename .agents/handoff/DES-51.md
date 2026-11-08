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

Pending reviewer review.
