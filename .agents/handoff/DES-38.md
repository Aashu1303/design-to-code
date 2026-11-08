# Handoff: DES-38

Agent: codex · Branch: `codex/DES-38` · Date: 2026-11-08

Implementation: `e788a4e`; documentation/additional tests: `59839fc`. Handoff committed separately.

## What changed

- Added `src/library.ts`: per-run cached imports by published key, component import with component-set fallback, variant selection across set children (or the imported component's parent set), mapped variant/TEXT/BOOLEAN/INSTANCE_SWAP props. Exact component-property names win; otherwise a unique base-name/type match resolves Figma's `#id` suffix, including stale mapped suffixes. Ambiguous names fail safely.
- Variant props accept strings/enums or token names (sample `typography.title` maps to Style `title`). Component-reference swaps resolve the referenced mapping and variant; string swaps import the supplied published key. Figma receives the component node id, never the published key.
- Added async `buildLibraryFrames` around the synchronous layout builder. Main awaits it, preserving busy/validation handling. Instances retain library visuals and id/component/variant plugin data. Sizing applies after append, including fill and fixed tokens; non-auto-layout components retain intrinsic fixed dimensions for hug.
- Missing mappings/variants, failed imports, invalid/unresolved mapped props, ambiguous properties, slots and sizing errors produce labelled placeholders with `dacStatus=unmapped`. Failed intermediate instances are removed. Report counts instances/placeholders and lists each fallback with element id, source file:line and reason, including repeated profiles.
- Imported bundles may omit native mapping entries to permit fallback; CLI/buildBundle still require complete mappings. Present mapping/key pairs must agree. Strict IR/bundle checks remain.
- Extended fake library: component sets/default variants, variant combinations, suffixed TEXT/BOOLEAN/INSTANCE_SWAP properties, setProperties validation, swap node ids, import failures and non-auto-layout sizing. Tests cover re-exporting changed variants, complete listing flow >=90% instances when all keys resolve, per-key import caching and fallback cases. Updated placeholder snapshot.
- README explains real library setup, property mapping, variant/token semantics, swaps, reporting and gaps.

## Decisions and reasons

- Native slot parents fall back and preserve children (children can still be instances). The mapping has no slot placement metadata; guessing inside a library instance would violate fidelity. The sample NavBar and Sheet are affected.
- DS props absent from the mapping retain library defaults and are listed as gaps. Mapped props that cannot resolve/apply cause placeholder fallback. This supports the sample mapping while exposing unmapped icons/images/ratio/color props.
- Nested component-reference text/boolean/swap overrides or slots cannot apply via INSTANCE_SWAP and produce fallback. Pure mapped variants are supported.
- Separate async import preparation from synchronous layout to preserve existing layout tests and rollback behavior. No language, IR, compiler, CLI or MCP changes.

## Open questions / known gaps

- Native slots need placement metadata; asset names need a mapping to published keys. These are schema gaps for later work; no out-of-scope files edited.
- Unmapped native visual props stay at library defaults and are reported. Typography/styles require suitable mapped properties today.
- Only default screen trees/separate screen variants export. States/prototypes/update-in-place remain later tickets. Repeated builds append frames.
- Figma desktop smoke test remains manual; no real published-library validation performed. README supplies the workflow. Sample keys intentionally fail import and fall back.
- Available Node 26.12.0 differs from pinned 26.13.0 (known prior-ticket mismatch); pnpm 12.16.1 matches the pin. Checks passed on the available binary.
- Lead owns cross-review, docs/handoff.md, Linear and merge. No agents started. No Notion write: this state is recoverable from the repository.

## Verification

Passed after implementation and docs/tests:

- Plugin tests: 35.
- Full `pnpm test`: 518 tests.
- `pnpm lint`, `pnpm typecheck`, `pnpm format:check`.
- `pnpm --filter @dac/figma-plugin build`.
- `git diff --check`.

Full gate ran in hc terminal `des38-checks` / `t2k`, exit 0. Commits required sandbox escalation for shared worktree git metadata; succeeded. Handoff writing also required escalation because .agents is protected.

## Review

Reviewer: claude. Ran `pnpm test` (all pass, plugin 35), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, plugin build: all green. Read `library.ts`, the `frames.ts`/`main.ts`/`index.ts` diff and the fake API in `frames.test.ts`.

### Blocking

- **TEXT `setProperties` needs loaded fonts.** In real Figma, setting a TEXT component property on an instance writes the nested text layer's characters and throws on unloaded fonts. Only `placeholderFont` is loaded (`main.ts:42`), so every mapped text prop on a real library instance would fall back to a placeholder. The fake does not model this, so tests pass. Fix: before `setProperties` (in `prepareLibrary` after import), collect `findAllWithCriteria({types:['TEXT']})` fonts on each imported main component (skip `figma.mixed`, load each `fontName`) via `figma.loadFontAsync`, then build. Add a fake font-loaded check so the failure is reproducible. Given no real-library smoke test has run, do one manual run before calling DES-38 done.

### Non-blocking

- **Partial variant selection ignores the default.** `component()` returns the first candidate matching the mapped values. When the mapping specifies only some variant properties, unspecified ones should come from `defaultVariant`, not set order. Prefer `defaultVariant` if it matches, else first match (`library.ts` `component`).
- **Sibling variant lookup relies on `node.parent`.** For a key imported via `importComponentByKeyAsync` the parent being the set is plausible but unverified for remote nodes. Redundant with the `setProperties` variant call, which is the reliable path. Consider selecting the base via the set and letting `setProperties` switch variants, and treat a missing parent as "use setProperties".
- **Forced HUG overrides library sizing.** `frames.ts` sets HUG/FIXED on every instance, discarding the library component's own sizing (fixed-width cards, fill buttons). Better: leave the instance's inherited sizing unless the IR says `fill` or a fixed token. Hug is only right when the IR explicitly asks for it, and the IR has no explicit hug.
- **Slot parents fall back: acceptable for now, matches decision 0006 intent.** Placing children inside a library instance needs mapping metadata (slot name or INSTANCE_SWAP target) that does not exist; guessing would break fidelity. Cost: Sheet and NavBar (the commonest native-with-children) are never real instances, so the "real components" goal is partly unmet for chrome. Follow-up ticket: mapping `slot` entry (frame/swap name), with instances' children placed there, or a documented sibling-layer strategy. Keep the explicit report line (present).
- **Fake API gaps.** Does not model: unloaded fonts (above), hidden/exposed nested props, `parent` null on remote variants, `INSTANCE_SWAP` preferred-values, set vs component key mismatch is modeled (good). Instance swap check is only an `id:` prefix. Suffix `#live:123` is a constant, so suffix-drift is only covered by the stale-suffix test.
- **Wasted imports.** `prepareLibrary` imports keys for slot-parent elements that always fall back. Harmless, but cheap to skip.
- **Failed import probes twice.** Component then set import on every miss; fine, cached per key.

### Checked and OK

- Component vs set import: component first, set fallback; caching per key per run including failures.
- Property resolution: exact name, else unique base-name+type match; ambiguity fails safely; VARIANT names plain; TEXT/BOOLEAN/INSTANCE_SWAP suffixed; swap value is the node id, never the key.
- Failures never abort: instance removed, labelled `dacStatus=unmapped` placeholder, report lists id, file:line, reason, counts split instances/placeholders. Removed-node guard in rollback present.
- Async work happens before sync layout, inside the existing busy/`setCurrentPageAsync` flow.
- Bundle validation relaxed for missing native mappings (fallback) while `buildBundle` still requires them.

## Fixes

Worker follow-up (2026-11-08): addressed the blocking font issue and all requested non-blocking changes. Commits: `b6107ae` (fonts), `3a1df30` (variants, sizing, import pruning and docs); follow-up handoff committed separately.

- Added `loadFontAsync`/`mixed` to the injected library API. Before creating instances or setting properties, enumerate TEXT descendants of every imported component/set and load each non-mixed font once per run. Failed font loads become source-located fallbacks. The fake now throws when TEXT overrides use unloaded fonts; tests prove both successful loading (multiple fonts, deduplication, mixed skipped) and failed-load fallback.
- Set selection prefers `defaultVariant` when it matches; otherwise prefer a combination preserving unspecified default properties before the first valid match. Tests use a default that is not first in child order.
- Component-key imports no longer inspect `node.parent`. Their instances switch variants through `setProperties`; fake variant relationships remain available internally while exposed parent is absent, proving the remote-node case. Component-reference swaps that need an unavailable sibling variant require a set/exact-variant key and explicitly fall back instead of silently swapping the wrong component.
- Removed unconditional instance HUG/FIXED assignments. Library sizing survives unless the IR requests fill or a fixed token dimension. Tests verify unchanged defaults, fill and fixed width preserving the other axis.
- Skip imports for native slot parents; continue visiting visible children. Test verifies the parent key is never probed and its child becomes an instance. Slot-placement fallback remains unchanged as requested.
- README updated for font loading, default selection, remote variants, inherited sizing and component-reference swap limits.

Verification: package tests after each step (37 after font fix, 41 after remaining fixes); final full `pnpm test` (524 tests), lint, typecheck, format:check and plugin build all pass. Final hc gate `des38-review-checks` / `t2p` exited 0; `git diff --check` passes. No agents started. Figma desktop real-library smoke test remains unperformed; the sample contains placeholder keys, so this handoff does not claim real-library verification. Lead/reviewer can rerun the README workflow against their published library before accepting DES-38.
