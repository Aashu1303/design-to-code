# DES-36 handoff

Branch: `codex/DES-36` · Author: Codex · Reviewer: Claude (pending)

## Changes

Replaced placeholder with a strict versioned Zod bundle contract, `buildBundle`, readable JSON validation (including `ir.checkProject`), and pure screen/profile listing. Added a Figma Plugin API entry point, file/paste UI, esbuild distribution, committed listing bundle, five Vitest tests, and README local setup/bundle documentation. No node creation, network access, root configuration changes, or IR changes.

## Decisions

- Bundle version `"1"` is independent of IR version `"0.2"`.
- `profiles` selects unique IR profile names; canonical definitions stay inside the IR. Defaults to all profiles. Screens without matching selected profiles remain visible.
- Partial/empty key maps support review-only loading. Unknown component names and empty keys are rejected. The listing fixture has no published Figma keys, so its map is empty.
- No extra bundle fields. User content renders as text nodes.

## Verification

Passed `pnpm --filter @dac/figma-plugin sample`, `pnpm --filter @dac/figma-plugin build`, `pnpm test` (85 tests, five plugin), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check`.

Figma desktop was not launched; interactive manifest/UI smoke testing remains for review. README has exact import steps. Build output is ignored.

Environment: Node v26.12.0 vs pinned v26.13.0; pnpm 12.16.1. Default offline install lacked tarballs and online install hit DNS restrictions. Existing cache worked with `pnpm install --offline --store-dir /Users/aashutoshagrawal/Library/pnpm/store/v11 --ignore-scripts`; cached esbuild binary builds successfully.

## Open questions

- Future rendering needs token values and asset payloads/resolution beyond named IR references. No schema changes made.
- State export, mapping completeness, native/composed mapping requirements, and remote key validity belong to later export tickets.
- Lead owns cross-review and updating `docs/handoff.md`.

## Review

Pending Claude cross-review.
