# DES-47 handoff

Worker: Codex. Branch: `codex/DES-47`. Implementation commit: `d138480`.

## Changes

- Mapping v1 accepts optional prop `path` and `values`. DAC052 rejects empty/whitespace paths, empty map keys/values, and values on text/boolean props. README includes Rasoi examples.
- Export applies main properties first, then resolves each active path by exact layer name in `instance.exposedInstances`. Exactly one match is required. All four property kinds work on nested instances; failures clean up the main instance through the existing placeholder flow.
- Variant and instance-swap mappings translate values, preserving unlisted values. Boolean variant values stringify before lookup. Swap strings, enums and icon/image asset names import the translated key and set its node id. Component-ref swap limitations remain enforced, including nested variant overrides.
- Mapping forecast already counts mapped props as covered. Actual fidelity labels missing/ambiguous exposed-instance failures as property gaps, preserving the fallback reason and source location.
- Tests cover validation, nested text/boolean/variant/swap overrides, zero/one/two exposed matches, mapped string/enum/icon swaps, Bool axes with and without maps, forecast coverage and actual gap classification.

## Decisions and limitations

The brief requires both failure through the existing placeholder flow and a property-gap classification for missing exposed instances. Both are implemented: the failed element becomes a placeholder (reducing actual instance share), while its reason is a property gap rather than a blocking entry. Forecast cannot inspect remote layers and assumes these mappings are covered. Duplicate exposed names use the same classification.

No fixtures, examples, compiler decisions, or other packages were changed. Forecast/report files used are all within `packages/figma-plugin/src/` (`fidelity.ts` unchanged; `actual-fidelity.ts` updated). No outside-scope forecast file was changed.

Real Figma library smoke testing remains for the human; automated verification uses mock Figma.

## Verification

All pass on Node `26.13.0`, pnpm `12.16.1`:

- `pnpm test`: 797 tests across all workspace suites.
- `pnpm lint`
- `pnpm typecheck`
- `pnpm format:check`
- `git diff --check`

Machine default is Node 26.12.0; final checks used Node 26.13.0 downloaded via `pnpm dlx node@26.13.0`, with its binary directory prepended to PATH.

## Review

Pending lead/Claude cross-review. No agents were started. Lead owns `docs/handoff.md`, Linear updates, and merge.
