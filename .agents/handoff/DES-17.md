# DES-17 handoff

Author: Codex, 2026-11-08. Branch: `codex/DES-17`. Ready for Claude cross-review.

## What changed

- Added `src/tokens/`: pure DTCG loading, group/explicit/alias type inheritance, chained and composite aliases, per-theme resolution, validation, exact structural JSON key ranges, syntax-error positions. Invalid inputs report DAC051; public loader and compiler never throw.
- Supported types: color, dimension (px/rem), typography, number, fontFamily, fontWeight. Unsupported DTCG types are diagnosed.
- Lowering resolves by explicit property mapping: Spacing → spacing/dimension; Sizing → size/dimension (plus fill/hug); Color/Colour → color/color; TextStyle → type/typography; Radius → radius/dimension. Unknown, ambiguous, wrong-category/type names give DAC008; raw token-only literals give DAC007.
- Resolution covers defaults, variants, template properties, screens, states and screen variants. Component prop references retain precedence. Lookups use an index; repeated inherited lowering deduplicates source-local diagnostics/uses.
- Token symbols use canonical paths; declaration ranges cover JSON leaf keys, use ranges cover bare `.dac` names. Keywords, enums, assets, ids and prop references are no longer token uses.
- IR includes sorted `tokens` entries with path, DTCG type and light/dark resolved values. `{ category, name }` refs address `${category}.${name}`; nested paths remain in `name`. `ir.Project` checks values, duplicate paths and references across templates/elements/overrides/effects.
- Added listing dark colors and `color.canvas` alias; regenerated listing snapshots, ListingDetail IR, JSON Schema and Figma sample bundle. Added DAC007/DAC008/DAC051 fixtures, loader/lowerer/IR tests, README and error catalog documentation. No CLI or preview edits.

## Decisions

- IR stays **0.2**: table is optional on legacy input, always emitted by the compiler (even empty), and validated when present. Flat token reference shape is unchanged.
- Light is default. JSON files under `tokens/` define light; `*.dark.json` override canonical paths for dark. Dark paths must exist in light and retain their type. Unchanged definitions inherit light. Aliases resolve afresh for each theme, following overrides automatically.
- Bare names select one unique leaf in the required category/type. Nested duplicate leaves give DAC008. Property categories are an explicit compiler convention; DTCG group names themselves only organize paths.
- Source: https://www.designtokens.org/tr/2025.10/format/ (type precedence and values). Implements the scoped subset, not the full resolver specification (`$ref`, `$extends`, other composites are outside this ticket).

## Acceptance

- [x] Groups/type inheritance, aliases/chains/cycles, color/dimension/typography/number; malformed files give ranged diagnostics, never throw.
- [x] Explicit category resolution for property types.
- [x] DAC007/DAC008 and failing fixtures.
- [x] Light/default and dark per-token values; convention documented in IR README.
- [x] IR table, reference validation, schema and listing snapshots updated.
- [x] Canonical token symbols, exact JSON key ranges, real token uses only.
- [x] Full checks pass.

## Verification

- `pnpm test`: all 294 workspace tests pass (260 compiler).
- `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `git diff --check`: pass.
- `pnpm --filter @dac/figma-plugin sample`: regenerated successfully.
- Available Node is 26.12.0; requested 26.13.0 is absent from the usual nvm location. Used installed Node and pinned pnpm 12.16.1.
- Sandbox blocks tsx CLI IPC pipes; schema generation used equivalent `node --import ./packages/compiler/node_modules/tsx/dist/loader.mjs packages/compiler/src/ir/generate.ts`. Listing regenerated through the same loader with a temporary script.

## Follow-ups / limits

- Preview still reads token files: switch it to `project.tokens` in the specified follow-up. Figma variable import remains DES-22.
- Custom category/enum declarations need phase-2 DS format. DAC100 warning emission is not added; prop precedence is preserved and tested.
- Legacy IR without `tokens` retains previous validation behavior; compiler output always supplies and validates the table.
- Lead owns cross-review, `docs/handoff.md`, merge and Linear closure. No other agents started.

## Review

Pending Claude cross-review.
