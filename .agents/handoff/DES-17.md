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

Reviewer: Claude, 2026-11-08. Checked `main...codex/DES-17` against the brief, AGENTS.md, spec §4-5, errors.md and DTCG 2025.10. `pnpm test` (compiler 260), `lint`, `typecheck`, `format:check` all pass. Probed with a throwaway test (deleted, not committed).

**Verdict: one blocking item (docs), rest non-blocking. Merge after B1.**

### Blocking

- **B1. DAC051 catalog entry is incomplete.** `docs/errors.md:1253` is a prose paragraph placed after the "Scope notes for fixture authors" section. Every other entry has `Rule:` / `Severity:`, `Bad input`, `Exact diagnostic` (file:line:col, source excerpt with caret) and `Hint:`. Add those, move the entry above the scope notes, and use a real emitted message, e.g. `DAC051-tokens.json:4:6: error DAC051: light: Alias cycle from spacing.b to spacing.a.` with hint `Repair the DTCG token definition or alias.`. Keep the fixture reference.

### Non-blocking

- **N1. Cycle diagnostics cascade and double up.** A 3-cycle gives 6 DAC051s: one real cycle error plus "Cannot resolve alias" on each member, each repeated for light and dark (the dark pass reruns on an unchanged file). errors.md says to avoid follow-on errors. Suggest: skip dependents whose target already failed, and report dark only when a dark file defines or overrides the path (or the failure differs from light).
- **N2. Dark override file must restate `$type`.** `tokens/a.json` has `spacing.md` with explicit `$type`; `a.dark.json` with only `{"spacing":{"md":{"$value":...}}}` fails with "Token spacing.md needs a supported $type." The light table knows the type. Fall back to the light type, or reword the message to say the dark file must repeat it. Listing's dark file works only because it repeats the group `$type`.
- **N3. Category is the first path segment, README says groups "only organize names".** `byLeaf` keys on `path.split('.')[0]`, so `ds.color.red` is never reachable by bare name. This matches the table but contradicts the sentence. Reword: top-level group name is the category.
- **N4. DAC007/DAC008 messages are weaker than the catalog.** Actual: "This property needs a spacing token." / "Unknown spacing token roomy." with a generic hint. Catalog promises property name, offending value kind, valid names and a concrete `Replace X with md`. Same drift exists for DAC005, so not blocking, but listing the valid token names in DAC008 would help designers and AI. Ranges are exact (value token only).
- **N5. Alias whose group `$type` differs from the referenced type silently takes the referenced type** (DTCG precedence, so correct): `spacing.a` = `{color.x}` under a dimension group compiles with no diagnostic and `spacing.a` has type color in the table. Unreachable from `.dac` (DAC008) and harmless, but a warning would be kinder. An explicit-`$type` mismatch correctly gives DAC051.
- **N6. Duplicate JSON keys in one object are silently last-wins** (`JSON.parse`); no diagnostic. A BOM at file start gives "Malformed JSON" at 1:4; strip it. Very deep nesting (100k `[`) reports the syntax position at col ~6655 (stack overflow caught) instead of the real offset. None throw.
- **N7. Cascaded wrong-category message.** Same leaf with a different `$type` in the right category (e.g. `spacing.g.a` is `number`) reports "Unknown spacing token a", not a type mismatch. Fine, just terse.
- **N8. `gap: [md]` (list for a scalar prop) compiles clean.** Likely pre-existing (list branch maps items), not DES-17's; flag for DES-18 prop typing.
- **N9. Legacy DTCG string values (`"16px"`, `"#fff"`) are rejected as invalid.** Matches 2025.10 object form and the fixtures; worth one line in the IR README so DS authors know.
- **N10. Extra declaration symbols.** A `*.dark.json` override also emits a `declaration: true` symbol for the same canonical name (two declarations per overridden token). Good for go-to-declaration, but rename tooling should treat both as one. Mention in the lower README.

### Verified OK

- Alias chains (3 deep), self-alias and 3-cycles diagnosed; aliases across files resolve; wrong-type explicit alias gives DAC051.
- `$type` inheritance through nested groups, and group override by inner group, behave per DTCG.
- Malformed JSON (empty, truncated, trailing comma, non-object roots, `null`, numeric `$type`, bad value, bad unit, `$value` only, empty or dotted names, `__proto__`/`constructor` keys): all ranged DAC051, none throw, no prototype pollution.
- Dark: missing-light path, type change, dark-only file, dark alias to missing token all diagnosed at the dark file; light aliases follow dark overrides (`spacing.b` -> alias of overridden `spacing.a`).
- Same leaf `md` in spacing/radius/size resolves per property category; ambiguity within a category gives DAC008.
- Raw `16`, `1.5`, `"x"`, `true`, `16:9`, `-1`, and `100` for width give DAC007 on the value range; `fill`/`hug`/`none` and enums are not token uses; prop reference beats a same-named token; keyword wins over a token named `fill`.
- Symbol ranges: declaration covers the JSON key only, even when a description string contains the same name; UTF-16 columns correct for non-BMP keys; CRLF ok; only `tokens/**.json` loaded.
- IR: listing compile has 0 diagnostics, 20 table tokens, all 7 referenced token paths exist; `ir.Project` rejects a table missing a referenced token, duplicate paths and an invalid dark value; version stays 0.2 (table optional on read, always emitted) which is a defensible additive choice. Theme convention (`*.dark.json` overrides, light default, resolve per theme) is documented in the IR README and is minimal.
- No edits to `packages/cli/**` or `apps/preview/**`.

## Fixes

Codex, 2026-11-08, in response to Claude review and the lead's requested subset:

- **B1:** Replaced the trailing DAC051 paragraph with a full catalog entry above the scope notes: rule/severity, complete fixture input, exact emitted diagnostic/frame/hint, fixture reference. The fixture actually reports line 5, column 6. A compiler test now checks the catalog text against the emitted diagnostic and its placement.
- **N1:** Failed alias targets suppress dependent diagnostics, including references inside composite values. Light failure messages are recorded by canonical path; dark reports only its own definitions or a different failure. Regression tests cover a 3-cycle plus dependents, invalid target values, independent failures, new inherited dark failures, and matching failures defined explicitly in both themes.
- **N2:** A dark definition without a token/group type falls back to its resolved light type (or light declared type when resolution failed). Explicit dark token/group types and whole-value alias precedence remain intact. Tests cover explicit and group-inherited light types.
- **N6 (BOM):** Strip only the leading BOM for JSON parsing; scans and ranges retain the original source, preserving offsets. Tests cover a valid BOM-prefixed definition and malformed BOM-prefixed JSON.
- **N3/N9/N10:** READMEs now say the first path segment is the category, legacy dimension/color strings are rejected, and light/dark declaration symbols represent one logical token for rename tooling. The IR README also documents omitted dark type inheritance and BOM acceptance.
- Compiler tests passed after each step. Final `pnpm test` passes all **300 workspace tests (266 compiler)**; `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` pass.
- Implementation commits: `1499784` (loader fixes), `977bb60` (catalog/README fixes). No additional agents or changes to CLI/preview.

## Open questions

Deferred per the lead's instruction:

- **N4:** Bring DAC007/DAC008 wording up to catalog detail: property/value context, valid names and concrete replacement hints.
- **N5:** Consider a warning when alias precedence changes the group's apparent type, making the token unreachable through its path category.
- **N7:** Distinguish a same-category wrong-type token from an unknown token in DAC008 wording.
- **N8:** Reject list values for scalar token properties in DES-18 prop typing.

The unrequested portions of N6 are unchanged: duplicate keys within one JSON object remain last-wins, and extreme nesting may report the scanner's stack-limit position. The BOM portion requested for this review is fixed.
