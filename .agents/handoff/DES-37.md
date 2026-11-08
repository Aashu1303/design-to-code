# Handoff: DES-37

Agent: codex · Branch: `codex/DES-37`

Commits: `81a8704` (CLI export), `130ac33` (frames, plugin messaging/UI, tests, docs). Handoff committed separately.

## What changed

- `dac export figma [path] [-o file]` reuses check's `readProject` collector, compiles, reports diagnostics, and writes a validated bundle with IR, all profiles, resolved tokens and compiler-checked mapping/keys. Compiler errors preserve existing output. Default output: `figma.bundle.json`; usage/I/O/missing required mappings exit 2.
- UI loads JSON, lets users select screens and a page name, and sends a build request. Main independently revalidates bundle and selections before mutation; serializes requests during async font/page/variable loading.
- Injected builder creates one viewport frame per selected screen/target profile with safe areas, Stack/Row/List auto layout, gap/padding/alignment, explicit hug/fill/fixed sizing, Space, List dividers/empty refs and clipping/scroll direction. Native placeholders carry element id/component/variant/placeholder plugin data, labels and string props.
- Compatible local variables named `spacing.md` or `spacing/md` bind numeric fields and colors. Missing variables use IR light values (rem = 16px). Background/divider colors use tokens. Completion reports unique bound names and warnings.
- Fake API tests snapshot compiled ListingDetail on all three profiles, assert properties and invalid FILL ordering; focused token/layout tests and main-thread trust-boundary/page/serialization tests. CLI tests cover listing export, compiler errors preserving output and invalid arguments.
- README export/load/run instructions and known gaps. Lockfile only adds CLI → plugin workspace dependency to reuse `buildBundle`.

## Decisions I made (and why)

- Bundle v1/IR unchanged; reuse `CompileResult.figmaMapping`. No compiler/fixture edits.
- Renderer takes API/page/bundle/selections/variables, with no global Figma state or async lookups. Main loads fonts, local variables and dynamic pages.
- Default named page `Design-as-Code`; existing page loads asynchronously, otherwise created. Frames arranged horizontally. Repeated builds append another set; replacement is DES-39.
- Labels use Inter Regular; default dividers translucent black, screen background white. Native visuals/dimensions await DES-38.
- Preserve preview sizing semantics: explicit cross-axis fill stretches; default hug remains intrinsic even with align stretch. Coordinates remain points/CSS pixels, not density-scaled.
- No remote variable imports because IR/mapping has no variable keys. Match file variables by canonical name and compatible type; no collections/modes created.

## Open questions

- No blocking IR omissions for this ticket.
- Non-sRGB colors without hex fallback warn unless supplied by a variable. Typography/assets/native component-reference visuals await DES-38. Existing variable modes govern bindings; literal fallback is light.
- Scroll snap has no direct auto layout equivalent and warns. Scrolling requires constrained dimensions and overflowing children. States/prototype links/update-in-place remain later scope.
- Old bundles without token values can bind file variables; missing numeric values otherwise use zero with a warning. Fixed zero dimensions clamp to 0.01 for Figma resize.
- Figma desktop smoke test remains for reviewer/human; README gives exact steps. No visual fidelity claim for placeholders.
- Lead owns cross-review, docs/handoff.md, Linear and merge. No other agents started; all changed paths are within brief.

## How to verify

Passed: package tests (CLI 66, plugin 11); full `pnpm test` (426 tests); `pnpm lint`; `pnpm typecheck`; `pnpm format:check`; `git diff --check`; plugin build. Built main parses as a classic script via `node:vm.Script`.

`pnpm exec dac export figma fixtures/listing -o /tmp/des37.bundle.json` exports 4 screens, all 3 profiles, token table and placeholder keys.

Desktop smoke: build plugin, import `packages/figma-plugin/dist/plugin/manifest.json`, load the exported JSON, select ListingDetail and build. Expect 3 viewport frames, safe-area padding, native labels/text, layout fields and a variable report. Add FLOAT variable `spacing/md` to check binding; without it spacing uses IR light values.

Environment: pnpm 12.16.1; available Node 26.12.0 (repo pins 26.13.0; no installed pinned binary/version manager found). Offline install lacked tarballs; approved install using shared pnpm store restored dependencies. No dependency version changes.

## Review

Reviewer: Claude (worker). Ran: `pnpm test`, `lint`, `typecheck`, `format:check` all pass; plugin build OK; `pnpm exec dac export figma fixtures/listing -o <tmp>` exports 4 screens; worktree clean after. No Figma desktop smoke run (not possible here).

Verdict: approve after fixing blocking item 1 (real-Figma sizing bug the fake API can't catch).

### Blocking

1. **`node.resize()` on auto layout frames sets BOTH axes to FIXED in real Figma** (`frames.ts`, size-token branch of the `width`/`height` loop, ~L218-226). `resize(w, node.height)` for a `width: <token>` element silently turns height from HUG into FIXED at whatever height it has at that moment (and the reverse for `height`). Preview semantics: only the named axis is fixed, the other hugs. Fix: after `resize`, re-assign the other axis (`layoutSizingVertical = 'HUG'` / prior value), or set sizing after all resizes, or avoid `resize` and set `layoutSizingX='FIXED'` then `resize` once with both dims then restore the other axis. Same pitfall for root frames is harmless (both fixed). Fake `FakeNode.resize` in `frames.test.ts` doesn't model this (it only stores width/height), so tests pass while Figma would differ. Make the fake flip both sizing fields to FIXED on `resize` for frames with `layoutMode !== 'NONE'` and add a test: element with only `width: <token>` keeps `layoutSizingVertical === 'HUG'`.

### Non-blocking

2. `main.ts`: `if (busy) return;` drops a second build request with no `result` message, so the UI can sit on "Building..." (or whatever it shows). Post a "Busy, try again" result instead.
3. `main.ts`: failure mid-`buildFrames` (e.g. unexpected API throw) leaves partial frames on the page; no rollback. Wrap and `remove()` created frames (report.frames is only returned on success, so track them in the builder or via a try/catch inside it).
4. `main.ts`: page lookup compares `request.page` untrimmed but validation trims; pass the trimmed name consistently. `figma.root.children.find` is fine under dynamic-page (page list is available), `loadAsync` / `setCurrentPageAsync` / `getLocalVariablesAsync` / `loadFontAsync` before text are all correct.
5. Scroll: no warning when `scroll`/`overflow: scroll` is set on a frame that is HUG on the scroll axis (it can never overflow, so Figma scroll is a no-op). Handoff says README documents it; a builder warning would match the report goal.
6. `color` prop on a native placeholder is applied as a frame fill, so a text-colour token paints the placeholder background. Acceptable for placeholder, but `color` on primitives (if allowed) would do the same. Consider skipping `color` for fills or applying it to the label text.
7. `align: stretch` maps to MIN (correct per preview: hug children keep intrinsic size, explicit `width: fill` uses FILL). Good. `justify: between` -> SPACE_BETWEEN correct. Note `end`/`center` etc. fine. Dividers: 1px fixed height, FILL width, `color.border` bound, fallback 12% black matches preview rgba fallback. Matches `Render.tsx`.
8. `states` (`ir.applyState`) are ignored; only the default element tree is built. Fine for scope; mention in README gaps if not already.
9. Fixed-zero clamp to 0.01 and `Math.max(0, ...)` on padding/gap are sensible; bound variable still overrides on real Figma, so a negative variable value would be set by Figma, not clamped. Edge only.
10. Fake API fidelity otherwise decent: FILL-before-append and HUG-without-auto-layout guarded; `resize` rejects <=0. Missing: resize->FIXED coupling (see 1), `appendChild` reparenting from the page, text `fontName`-before-`characters` ordering, `setBoundVariable` field/type validity. Snapshot is stable and committed.

### Checked, OK

- Mapping vs `layout.ts`: Stack/List column, Row row; gap/padding from tokens; Space sized on parent axis (root parent = column); fill main axis -> FILL, cross-axis -> FILL; hug default; scroll vertical/horizontal -> clipsContent + overflowDirection; clip -> clipsContent; List dividers between children only; empty ref rendered when no children; screen frame = profile viewport with safe-area padding on all 3 profiles.
- Variable binding by name (`a.b` or `a/b`, type-checked), literal fallback from IR light value (rem=16), `bound` report deduped and sorted; paint binding via `variables.setBoundVariableForPaint`.
- Main thread: `Bundle.parse` re-validates (schema + `checkProject` + profile/mapping/key consistency), screens re-checked against bundle, page name validated, never trusts UI. Serialized by `busy`.
- Placeholders: name `Type.variant · id`, plugin data `dacId`/`dacComponent`/`dacVariant`/`dacPlaceholder`, string props as text; fonts loaded before `createText`.
- CLI: same collection as check (`readProject`); compile errors print diagnostics, exit 1, and no output written (test covers preserved output); usage errors exit 2.

## Fixes

Addressed review items 1–6, 8 and the cheap fake-API checks from 10:

- Token dimension resize restores the other axis's previous sizing because Figma resize forces both axes to FIXED. The fake models that coupling. Four regressions cover width-only/height-only tokens with the other axis HUG or FILL.
- Busy requests receive an explicit result; trimmed page names are used for both lookup and creation. Main-thread tests assert both behaviors.
- Builder tracks every created frame/text node and removes them in reverse order if construction throws, preserving pre-existing content. Regression injects failure on the second profile after the first completed and verifies cleanup.
- Horizontal, vertical and overflow scroll containers warn if their scroll axis is HUG. Tests verify warnings disappear when constrained with fill.
- Text color props no longer paint placeholder fills; background remains supported. README explicitly states interactive states are not exported and documents these changes.
- Fake validates fontName before characters, numeric binding field/type compatibility and paint color binding types; reparenting detaches from the former parent and removed nodes are tracked. ListingDetail snapshot remains unchanged.

Verification: plugin package 21 tests, CLI 66; full `pnpm test` 436 tests; `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, plugin build and `git diff --check` pass. Figma desktop smoke remains manual. Ready for lead/reviewer follow-up.
