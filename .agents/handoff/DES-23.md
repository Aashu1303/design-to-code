# Handoff: DES-23

Agent: claude   Branch: claude/DES-23   Commit: 66c81cc

## What changed

`apps/preview` is now a React 19 + Vite 8 app (placeholder `index.ts` removed).

- `src/sources.ts`: bundles every `fixtures/*/ir/*.ir.json` with its sibling `fixtures/*/ds/tokens/*.json` via `import.meta.glob`. Vite hot-reloads them, so editing a token file re-themes the preview with no code change.
- `src/project.ts`: `loadProject` validates with `ir.Project.safeParse` (structural + `checkProject` referential checks) and returns readable errors; `profilesFor` picks the profiles a screen targets.
- `src/tokens.ts`: `themeFromTokens(files)` turns DTCG files into `--dac-<path>` CSS vars: color (hex, or `color(<space> … / alpha)`), dimension, number/string, fontFamily, typography (a `font` shorthand plus `-letter-spacing`), `$type` inherited from groups, aliases `{a.b}` → `var(--dac-a-b)`. `cssVar(category, name)` builds the IR token reference.
- `src/layout.ts`: pure element → `CSSProperties` mapping for spec 5 (direction, gap, padding, align, justify, width/height fill/hug/token, scroll + snap, List overflow, Space).
- `src/Render.tsx`: `Screen` (device frame: profile viewport, safe areas as padding, theme vars inline) and `Node`. Non-primitives render as a dashed box labelled `Type.variant` plus the first string prop, containing their children. `List divider: true` draws separators; an empty `List` renders its `empty` component element.
- `src/App.tsx`: sidebar with project picker, "Open IR file" and "Token files" inputs, screen list, profile picker (screen targets only), IR errors.
- Tests (jsdom + Testing Library, 16): `layout.test.ts`, `tokens.test.ts` (fixture vars; editing a token file changes the theme), `Render.test.tsx` (primitives-only screen flex styles, viewport size, token change re-themes DOM, placeholders, empty List), `App.test.tsx` (fixture loads, screens listed, picking a screen/profile re-renders, invalid IR reported).
- `tsconfig.json`: `jsx`, DOM lib, `vite/client` types, project reference to `packages/compiler`; tsc emits to `dist/tsc`, `vite build` to `dist/app`; vitest only collects `src/**` (otherwise it picks up compiled tests in `dist`).

## Decisions I made (and why)

- **`align` default is `start`** (spec 5 lists no default). Matches Figma auto layout, which spec 5 says primitives map to 1:1, and keeps `width: hug` children hugging. CSS's own default would be `stretch`.
- **Screen root aligns to start** (changed after review: top-level elements hug like everywhere else; use `width: fill` to span the frame). Safe areas are padding on the frame.
- **`fill`** = `flex-grow: 1; flex-basis: 0; min-*: 0` on the parent's main axis, `align-self: stretch` on the cross axis. A size token is a fixed length with `flex-shrink: 0`. `Space` sizes along its parent's axis.
- **`List overflow: scroll`** = vertical `overflow: auto`; `clip` = `overflow: hidden`. `snap` only applies when `scroll` is set; snapping children get `scroll-snap-align: start`.
- **Composed instances also render as placeholders** (with their expanded body inside), per "non-primitive DS components render as a labelled placeholder box".
- **Validation uses `ir.Project.safeParse`** rather than calling `checkProject` with a reporter: it is the same checks plus the structural parse, and returns Zod issues with paths.

## Open questions

- **Token source isn't in the IR.** The preview pairs an IR with tokens by fixture folder convention (`fixtures/<x>/ir` ↔ `fixtures/<x>/ds/tokens`), or tokens picked by hand. Once the compiler emits a project, the IR (or a sidecar) should carry resolved token values or a token file location.
- **DS-specific fallbacks**: List dividers use `var(--dac-color-border, …)`, the frame uses `var(--dac-color-background, …)` and `var(--dac-type-body, …)`. These assume token names from the listing DS; real component rendering should decide where divider color and base type come from.
- **Formatting of `.tsx`**: root `format`/`format:check` globs cover `apps/**/*.ts` but not `.tsx` or `.html`. I ran Prettier on them by hand; the lead may want to add `"apps/**/*.tsx"` to the root scripts (root `package.json` is outside my allowed files).
- **Pre-existing**: `pnpm install` / `pnpm add` exit with `ERR_PNPM_IGNORED_BUILDS` for `esbuild@0.28.2` (already in the lockfile via `tsx`). Packages still install; `pnpm approve-builds` or `allowBuilds` in `pnpm-workspace.yaml` would silence it.
- Lockfile: besides additions, transitive `vite` deduped 8.3.5 → 8.3.6 (the version I added directly).

## How to verify

```
pnpm install
pnpm --filter @dac/preview dev     # open the URL; ListingDetail renders in ios/iphone-15
pnpm test && pnpm lint && pnpm typecheck && pnpm format:check
```

In the dev server, edit `fixtures/listing/ds/tokens/spacing.json` (e.g. `md` 16 → 40): the preview re-themes on save. Switch screens and profiles in the sidebar; the frame resizes to the profile viewport. Verified: dev server serves the app and bundles the fixtures, `vite build` succeeds, all root checks pass. I did not take a browser screenshot; behaviour is covered by the jsdom tests.

## Review

Codex review of `git diff main...HEAD` on `claude/DES-23` (2026-11-08).

- **Blocking (P2): `width: hug` is not preserved at the screen root or beneath stretched parents.** `src/layout.ts:38` returns no sizing rule for explicit or default `hug`, while `src/Render.tsx:111` sets the screen's `alignItems` to `stretch`. A top-level Row containing a small Space therefore fills the viewport width even with explicit `width: hug`; nested hug children also stretch under `Stack align: stretch`. Spec 5 defaults width/height to hug. Give hug an intrinsic size that survives parent stretching, with fill retaining its explicit stretching behavior, and add regression coverage for top-level and nested hug versus fill. The handoff's screen-root assumption conflicts with the specified default.
- **Blocking (P2): List dividers collapse to zero width with the default alignment.** `src/Render.tsx:13-15,28` creates an empty separator with only `borderTop`; `src/layout.ts:66` gives List `alignItems: flex-start`. The empty separator has no intrinsic width and does not stretch across the List, so `divider: true` inserts invisible zero-width borders. Stretch separators across the cross axis (and preserve their thickness), and test their sizing rather than only counting separator nodes.
- **Non-blocking: strengthen semantic-validation coverage.** `src/project.ts` correctly uses `ir.Project.safeParse`, whose super-refinement calls `checkProject` before App renders anything. However, `src/App.test.tsx:34-38` exercises only structurally invalid IR. Add a structurally valid fixture mutation with an unknown target/profile or duplicate id and assert that the error appears and no viewport renders, to protect the referential-validation requirement.
- **Non-blocking: root formatting scripts omit TSX/HTML.** The extra manual check passes, but future `pnpm format:check` runs will miss most preview UI files. Follow up in the root scripts when allowed; this is already acknowledged above.

Verified by inspection: Stack/Row/List direction; spacing-token gap/padding and Space axis; align/justify mapping; main-axis fill growth and cross-axis fill stretch; explicit scroll/snap and List overflow CSS; labelled native/composed placeholders retain their children; profile selection, viewport dimensions and safe-area padding. DTCG conversion covers every token type currently in `fixtures/listing/ds/tokens`: color, dimension (spacing/radius), and typography (font shorthand plus letter-spacing variable). Theme generation reads the token files without hard-coding their individual names. No source-text parsing or IR-schema changes were introduced.

Validation: `pnpm test` passed (96 tests overall, including 16 preview tests); `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm exec prettier --check 'apps/preview/**/*.tsx' 'apps/preview/**/*.html'`, and `pnpm --filter @dac/preview exec vite build` all passed. Existing tests cover the requested style mapping, token-file data changes, placeholders, empty List and profile selection, but jsdom does not compute flex geometry; the two layout findings above follow from the emitted CSS and need sizing regressions. No browser geometry verification was performed. Environment: pnpm 12.16.1 matches the pin; installed Node is 26.12.0 versus `.nvmrc` 26.13.0 (no nvm-managed version is installed).

## Fixes (377de5f)

- Blocking 1: `hug` (default or explicit) now emits `width`/`height: fit-content`, which beats `align: stretch` and keeps parent alignment; `fill` unchanged (main-axis grow, cross-axis `align-self: stretch`). Screen root `alignItems` is now `flex-start`. Tests: `layout.test.ts` (hug vs fill on both axes) and `Render.test.tsx` (top-level hug/fill Rows; hug, fill and placeholder children under `Stack align: stretch`).
- Blocking 2: List separators get `align-self: stretch; flex: none` plus the 1px top border. Test checks the separator styles under a default (`flex-start`) List.
- Non-blocking: `App.test.tsx` loads the listing IR with a screen targeting `ios/nope` (valid shape); asserts `unknown profile "ios/nope"` is shown and no viewport renders.
- Root format globs: skipped (lead widened them on main).
- Checks: `pnpm test` (preview 20 tests), `lint`, `typecheck`, `format:check`, Prettier on `apps/preview/**/*.tsx` + `index.html`, `vite build`: all pass.

