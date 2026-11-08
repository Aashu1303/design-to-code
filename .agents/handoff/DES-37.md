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

Pending Claude cross-review by lead.
