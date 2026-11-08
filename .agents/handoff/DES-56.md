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

Pending Claude cross-review.
