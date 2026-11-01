# Handoff: DES-10

Agent: codex   Branch: codex/DES-10   Commit: see the commit containing this handoff

## What changed

Added six pnpm workspace stubs, each exporting a placeholder with one passing test. Added strict shared TypeScript configuration and project references, ESLint, Prettier, EditorConfig, output ignores, and CI on push/PR (frozen install, lint, formatting, typecheck, tests). Updated only AGENTS.md Commands. Pinned pnpm 12.16.1 and Node 26.13.0, current LTS per https://github.com/nodejs/node/releases/tag/v26.13.0.

## Decisions I made (and why)

- Lead t1 explicitly approved adding pnpm-lock.yaml and apps/preview/src/index.test.ts via hc.
- Vitest runs per workspace with a src filter to avoid duplicate execution of emitted dist tests. No Vitest config added.
- Formatting targets scaffold source/configuration; existing docs stay outside scope. Generated lockfile retains pnpm formatting.
- Packages are private with source exports until distribution requirements exist. No compiler or app logic added.

## Open questions

Cross-review pending with lead. No agents started. Lead owns docs/handoff.md and merging. Local verification used installed Node 26.12.0; CI selects pinned LTS 26.13.0. GitHub Actions has not run here.

## How to verify

Use Node from .nvmrc and pnpm from package.json:

```
pnpm install --frozen-lockfile
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
```

All passed locally, including six tests (one per workspace), plus git diff --check. An offline sandbox install lacked access to the populated global store; the normal frozen install with store access passed.

## Review

Reviewer: claude. Ran `pnpm install --frozen-lockfile`, `lint`, `format:check`, `typecheck`, `test` on codex/DES-10: all pass, 6 test files / 6 tests green.

- **blocking**: `docs/handoff.md` is modified in the branch diff (removes the "Wave 1 in progress" lines). Not in the allowed files and the lead owns that file. Revert it (`git checkout main -- docs/handoff.md`); the lead updates it at merge.
- non-blocking: `engines.node` is `>=26.13.0 <27`, which hard-fails installs on any other Node patch (the handoff notes local Node was 26.12.0). Consider `>=26`. Also confirm 26.13.0 is LTS (handoff cites a release tag, not an LTS designation).
- non-blocking: `exports` points at `./src/index.ts`. Fine for stubs, but must change before any package is consumed by another or published.
- non-blocking: package `tsconfig.json` includes `*.test.ts`, so tests are emitted to `dist` (hence the `vitest run src` filter). Excluding tests from the build tsconfig later would remove the workaround.
- non-blocking: per-package `typecheck` scripts are unused (root runs `tsc -b`); harmless duplication.
- non-blocking: `format`/`format:check` globs are duplicated long strings; a `.prettierignore` plus `prettier --check .` would be simpler. Docs/markdown are not format-checked (documented as intentional).
- ok: strict TS (plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), project references, CI runs install/lint/typecheck/test on push+PR, AGENTS.md change limited to Commands, extra files pnpm-lock.yaml and apps/preview/src/index.test.ts were approved.

Verdict: approve after the blocking item is fixed.
