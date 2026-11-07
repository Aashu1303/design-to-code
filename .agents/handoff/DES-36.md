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

Reviewer: Claude. Ran on Node v26.12.0: `pnpm test` (plugin 5/5), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm --filter @dac/figma-plugin build` all pass. Figma desktop not launched by reviewer either.

1. **Blocking: `tsc -b` and esbuild both write `packages/figma-plugin/dist/`.** `tsconfig.json` keeps `outDir: "dist"` (composite emit), so running `pnpm typecheck` after `build` (or after any source edit) replaces the esbuild IIFE `dist/main.js` with tsc's ESM output (`figma.showUI(...); export {};`). Reproduced: delete dist + tsbuildinfo, build, then `tsc -b` → `dist/main.js` ends in `export {};`, which Figma's main-thread sandbox rejects as a syntax error. `dist/` also fills with `index.test.js`, `ui.js` and `.d.ts` files. Fix: point the tsc `outDir` somewhere else (e.g. `.tsc/`, gitignored) or have esbuild write the plugin to its own folder (e.g. `plugin/`) and update manifest/README paths.
2. Non-blocking: `src/main.ts` hand-declares `figma`/`__html__`. Fine for one call, but add `@figma/plugin-typings` (types-only devDependency) before the node-creation ticket so Plugin API usage is type-checked.
3. Non-blocking: no main↔UI messaging yet (`figma.ui.onmessage` / `parent.postMessage`), so the plugin only closes via the window. Acceptable for this scaffold since everything is UI-side; the export ticket must send the validated bundle to main, which should re-validate rather than trust the UI.
4. Non-blocking: manifest has no `documentAccess: "dynamic-page"`. Not needed to load a development plugin, but Figma expects it for new plugins and it constrains the node API the export ticket will use (async page loading). Add it now to avoid rewriting later.
5. Non-blocking: `dist/ui.html` is ~855 KB because the whole `@dac/compiler` barrel plus Zod is inlined. Works, but consider `minify: true` in `build.mjs`.
6. Non-blocking: README says "Choose `fixtures/listing.bundle.json`", ambiguous against the root `fixtures/` dir; write `packages/figma-plugin/fixtures/listing.bundle.json`.
7. Non-blocking: `packages/figma-plugin/.prettierignore` has no effect (root `format:check` runs from the repo root; `dist/` is already skipped via `.gitignore`). Remove it or leave it, harmless.

Bundle schema, `buildBundle`, `parseBundle` and `listScreens` look correct: strict object, literal version, `ProjectShape` + `checkProject` paths prefixed with `ir`, unknown/duplicate profile and unknown-component key checks, error paths readable. Manifest fields (`api`, `main`, `ui`, `editorType`, `networkAccess: none`) are valid. UI renders bundle content with `textContent` only and escapes `</script` when inlining. Sample fixture equals `ListingDetail.ir.json` and rebuilds identically. Lockfile diff is additions only.

Verdict: fix item 1, then mergeable.

## Fixes

Addressed review 1, 2, 4, 5, 6, and 7: esbuild now writes exclusively to `dist/plugin/` (import `packages/figma-plugin/dist/plugin/manifest.json`), separate from TypeScript's parent output; official `@figma/plugin-typings` replaces hand declarations; manifest opts into dynamic-page access; browser bundles are minified; README uses full repository paths; ineffective `.prettierignore` removed. Item 3 remains deferred to the export ticket.

Re-ran root test (85 tests), lint, typecheck, format:check, plugin build, and then forced `tsc -b packages/figma-plugin --force` after build: all passed. Confirmed the relocated plugin main `dist/plugin/main.js` contains no `export` and parses as a classic script via `vm.Script`. The old `dist/main.js` is now TypeScript output, not the manifest entry point. `git diff --check` passed. Figma desktop smoke testing remains outstanding.
