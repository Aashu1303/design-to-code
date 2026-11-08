# Handoff: DES-56

Agent: codex   Branch: codex/DES-56   Implementation commit: c9b9357

## What changed

- Added metadata `closestName`: case-insensitive matching and full Damerau-Levenshtein distance at most 2, with no suggestion for tied candidates.
- Added scoped suggestions for components (including references/bases), variants, properties (including variant defaults and state/screen overrides), tokens, screens (including dotted targets), states, registry enum values/assets, and actionable parts.
- Diagnostics carry optional `suggestion: { replacement, range }`; LSP diagnostic data exposes it and offers “Replace with `X`”. Exact name ranges preserve variant suffixes and interaction syntax.
- Unknown components skip property/variant and missing-slot checks. Independent children and action targets remain validated; existing diagnostic-code fixtures still pass.
- Updated the error catalog and added compiler/LSP tests. A recursive copy of Rasoi with one `AppButon.primary` typo produces exactly one DAC004 with “Did you mean `AppButton`?”.

## Decisions I made (and why)

- Kept candidates scoped to the receiving declaration/type, using existing metadata for primitive/universal props, tokens and registries. The matcher lives in the compiler metadata API.
- Structured suggestions avoid parsing hint prose in the LSP and provide an explicit replacement range.
- Retained independent action-target errors on unknown elements, consistent with the existing cross-file diagnostic test.
- Dotted screen targets use the complete target range for a single valid replacement.

## Open questions

- No product/spec decisions required.
- Installed Node is 26.12.0; `.nvmrc` requests 26.13.0, unavailable locally. Validation used 26.12.0 and pinned pnpm 12.16.1.
- Claude cross-review is pending. Lead owns `docs/handoff.md` and Linear updates, outside the brief's allowed files.

## How to verify

All passed after the final implementation change:

- `pnpm test` (all workspace packages)
- `pnpm lint`
- `pnpm typecheck`
- `pnpm format:check`
- `git diff --check`

`packages/compiler/src/lower/suggestions.test.ts` covers all nine name kinds, ties, distant names, case, transpositions, scoped overrides/screen variants, exact part ranges and the Rasoi typo. Each replacement in the main table is applied and recompiled successfully. `packages/lsp/src/actions.test.ts` checks the quick-fix title/edit; existing server tests verify generic prose diagnostics still offer no fix.

## Review

Reviewer: claude. Verdict: **approve with non-blocking follow-ups**. `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` all pass (Node 26.12.0).

Tried on a scratch copy of Rasoi: `AppButon.primary` with a `label` and `gap` property gives exactly one DAC004 "Did you mean `AppButton`?" and no DAC005 cascade; `go Bils` gives `Bills`; `AppText.titel` gives `title`; `txet` gives `text`; `gap: mdd` gives `md`; `screenPadin` gives `screenPadding`; `selected: bils` gives `bills`. Unrelated or tied names (`titel` vs `text` at distance 3, `xxz` tied across several tokens, `Text`) keep the generic hint. Real errors on sibling elements are still reported.

### Blocking

None.

### Non-blocking

1. `packages/compiler/src/metadata/index.ts` (`closestName`, `best = 3`): a flat distance of 2 gives false suggestions on short names. Measured: `closestName('xq', ['md'])` returns `md`, `('Foo', ['Tab','Row'])` returns `Row`, `('x', ['y'])` returns `y`, `('go', ['to'])` returns `to`. Fix: cap by length, e.g. allow `min(2, floor(input.length / 2))` edits (case-insensitive exact match always allowed), and add a no-suggestion test for these.
2. `packages/compiler/src/lower/tokens.ts:~113`: `width: fil` gets no suggestion because size keywords such as `fill` and `hug` are not in `index.leaves(...)`. Add the size keywords to the DAC008 candidates, or the typo hint is missing for the most common size value.
3. `packages/compiler/src/lower/declarations.ts:~733`: for an unknown component, `if (!isPrimitive && !components.has(componentName)) continue;` also skips component references in properties (`leading: Foo`, DAC004/DAC009 on referenced components). Those are independent of the unknown element; only the property-name and value checks should be skipped. Minor, but it hides real errors.
4. `docs/errors.md`: the same boilerplate paragraph is pasted into nine entries, each followed by a double blank line (formatting), placed before `Rule:`. It is wrong for DAC041/053/055/057 wording ("one in-scope name" is fine, "ties keep the generic hint" is fine, but those entries are not about components). DAC018 and DAC046 also gained suggestions but are not documented. The DAC004/DAC009 example outputs (`Buton`, `Button.loud`) still show the old hint prose, so they no longer match real output (`loud` has no unique near match and `Buton` now says "Did you mean `Button`?"). Fix: state the rule once in the preamble, add the suggestion to the DAC004 example and drop the per-entry copies except where the example changes.
5. Token typos are only reported once earlier phases are clean (pre-existing phase gating): with `AppButon` plus `gap: xxz` in the same file, only DAC004 shows. Not a regression, but worth a line in docs/errors.md.
6. `fixtures/errors/**`: none added or updated. Existing fixtures pass unchanged, but no fixture exercises a suggestion hint or the `suggestion` data field. Add one DAC004 fixture with a near-miss name, and one where the two nearest names tie.
7. `packages/lsp/src/actions.ts`: the `d.data` cast is repeated twice; read `suggestion` once. LSP quick fix itself is correct: it edits exactly the diagnostic's name range (variant suffix and `on tap pantry:` part ranges are preserved).
