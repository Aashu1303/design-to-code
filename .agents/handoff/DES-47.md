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

Reviewer: Claude. Verdict: **changes requested** (one blocking item, a design call). Everything else is sound.

Ran on this branch: `pnpm test` (all suites pass), `pnpm lint`, `pnpm typecheck`, `pnpm format:check` all pass. Reviewed against the Figma Plugin API from knowledge of it; no real-Figma run.

### Blocking

1. **A missing or ambiguous exposed instance turns the whole element into a placeholder.** `packages/figma-plugin/src/library.ts:251-258` throws, `instance.remove()` runs, and the element becomes a placeholder. That contradicts decision 0006 item 4 (real instances) and DES-44 (never lose the instance when avoidable). It also contradicts the report text in `packages/figma-plugin/src/fidelity.ts:185` ("Property gaps retain library defaults and do not reduce instance share"): here a "property gap" does drop the share and the node is not an instance. A renamed layer in ConfirmDialog would lose the whole dialog instead of one label.
   **Recommendation: skip, don't fail.** If the count is 0 or ≥2, skip every prop for that path, keep the instance, and record a gap. Skip on ≥2 as well, since writing to the wrong one is worse than leaving the default. Fix:
   - In `apply`/the path loop, replace the throw with a collected `gaps: string[]`. Stamp it on the instance with `setPluginData('dacGap', …)`, set where the instance is built in `frames.ts`.
   - In `actual-fidelity.ts:29-45`, for instance nodes read `dacGap` and push `property-gap` reasons. Drop the `startsWith('Exposed instance ')` string match at line 33; it is brittle coupling to an error message.
   - Update the tests below: count 0 and 2 should give `report.instances === 1`, the main-instance properties still applied, and a property-gap entry with no placeholder.
   - The brief asked for both "fails with clear reason" and "property gap, not blocking". Those conflict; this resolves it in favour of 0006. Lead should confirm.
2. (Follows from 1) Same inconsistency for an unresolvable nested property: `library.ts:196` `Cannot resolve … property` on a nested instance still throws and gives a blocking placeholder. Apply the same skip-and-gap treatment to `path` props (a renamed property on a nested instance is the same class of drift as a renamed layer). Main-instance behaviour can stay as is.

### Non-blocking

1. **Ordering is correct but untested.** `library.ts:240-258`: main `setProperties` runs first, then `instance.exposedInstances` is re-read per path, so a main variant switch that recreates nested instances can't leave stale refs. Good. `figma-fake.ts:242` gives a static `exposedInstances` array, so no test would catch someone reading it before `apply(instance)`. Fix: add a test where the main `setProperties` (variant or swap) replaces `exposedInstances` entries and assert the new ones get the nested values.
2. **Nested-variant font gap.** `library.ts:83-107` preloads fonts from the main component tree only. Switching a nested variant (e.g. AmountText `Tone`) can bring in a font style not in the main tree, so a later text write on it would throw. Fix: acceptable to defer; note it in README or load the swapped variant's fonts. Low risk on Rasoi.
3. **Value-map keys are not validated against the DS.** `packages/compiler/src/figma/index.ts:26`. A typo such as `useSon` passes the schema, and an unmapped value passes through, so Figma rejects `useSoon` at export and the element becomes a placeholder. The mapping validation already cross-checks the DS (slot needs a slot prop), so add a DAC052 check that each `values` key is a valid enum value, asset name or bool for the prop's type. Add a failing fixture, per AGENTS.md.
4. **`scalar` is looser than before.** `library.ts:16-21`: `asset` and `token` kinds are now accepted for `variant` props (previously `Invalid variant prop`), and `bool`/`token`/`enum` now preload as swap keys (`library.ts:84-88`), so `bool` on a swap prop gives an obscure "import by key `true`" failure. Fix: restrict `scalar` per prop kind, and keep a clear `Invalid instance swap prop` for non-string-like values.
5. **Test quality.**
   - `fidelity.test.ts` new test asserts `gaps.length > 0` without pinning the count, instance share or the specific reason. The fake never populates `exposedInstances` there, so it only proves the failure path. Tighten after blocker 1.
   - The nested test covers found, 0 and 2 matches well, but only one nested path. Add a two-path case (Cancel + Confirm) to prove each path targets its own instance.
   - No test for a variant `values` miss that passes through unchanged, or for `values` on the main instance's variant (only nested and boolean cases are covered).
   - Validation test: `path: ' '` is covered; add `path: ''`.
6. **Instance swap targeting a component set key.** `component(swapKey, {})` returns the default variant for sets, so `target.id` is a component id. OK. Worth one test so it doesn't regress.

## Fixes

Lead accepted skip-and-gap: missing/ambiguous exposed paths skip that path;
unresolvable nested properties skip the affected property. Library instances and
main properties survive. JSON `dacGap` plugin data supplies actual property gaps,
without error-message matching. Main-instance failures retain existing behavior.

Fixed Blocking 1–2 and Non-blocking 1, 3–6. Tests cover refresh after main writes,
two independent paths, retained main properties, renamed nested properties,
exact actual gap counts/share/reasons, empty paths, main variant value-map hits
and misses, invalid scalar rejection before imports, and default component-set
swap resolution. DAC052 validates Bool, enum, token and asset keys; Text keys are
unrestricted. Asset names use DS defaults/variants, matching current metadata.
The failing fixture is packages/compiler/src/figma/fixtures/invalid-values.json,
within the allowed scope; shared fixtures/examples are untouched.

Token variants remain supported: the parent implementation explicitly accepted
them and listing uses token-backed style variants, contrary to the review premise.
Asset variants and Bool/token swaps are rejected with clear errors.

Non-blocking 2 uses the permitted README documentation option: nested variant
fonts absent from the imported main tree are not preloaded; later text writes may
fail. README describes the workaround. Real-Figma smoke testing remains pending.

Verified full pnpm test, lint, typecheck and format:check on Node 26.13.0 / pnpm
12.16.1, plus git diff --check. This supersedes the earlier placeholder-flow
limitations. Fix cross-review remains with the lead/reviewer.
