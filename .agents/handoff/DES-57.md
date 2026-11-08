# Handoff: DES-57

Agent: codex   Branch: codex/DES-57   Implementation commit: afec39b

## What changed

- DAC008 candidates include type-specific keywords: width/height typos now suggest `fill` and `hug`.
- Unknown elements still validate component references and referenced variants in single/list property values while suppressing instance property cascades.
- Error catalog states the suggestion policy once, documents DAC018/DAC046 suggestions and token phase gating, and corrects DAC004/DAC009 example output.
- Added DAC004 near-match and tie fixtures, with assertions for hints, structured suggestion ranges/replacements, and absent suggestion data on ties.
- Preview regressions await settled non-OK/rejected diff requests before Close, verify return to one live frame, assert listing dark computed text colour, and check computed background/text/border role precedence and surface fallbacks.

## Decisions I made (and why)

- Reused each token type's keyword metadata so suggestions follow accepted values.
- Kept reference validation independent of the receiving component, since referenced names can be checked without knowing its prop schema.
- Used actual IR token entries and computed styles to exercise theme conversion, inheritance and fallback resolution together.

## Open questions

- No product/spec decisions required.
- Node 26.12.0 is installed; `.nvmrc` requests 26.13.0. Checks used installed Node and pinned pnpm 12.16.1.
- Claude cross-review remains for the lead. Shared docs/handoff.md and Linear were left to the lead, outside this brief's allowed files.

## How to verify

Passed: full `pnpm test` (1,029 Vitest tests plus tree-sitter suite), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `git diff --check`.

The full test suite required execution outside the sandbox because tree-sitter was denied process execution in the sandbox. The elevated full run passed.

Focused coverage: `packages/compiler/src/lower/suggestions.test.ts`, automatic lowerer fixture checks in `index.test.ts`, and `apps/preview/src/App.test.tsx`.

## Review

Pending Claude cross-review.
