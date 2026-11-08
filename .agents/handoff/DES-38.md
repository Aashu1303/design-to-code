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

Pending lead-assigned Claude cross-review. Worker stopped after handoff/report as instructed.
