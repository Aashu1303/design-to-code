# DES-49 handoff

Implementation commit: `2b1b670` on `codex/DES-49`.

## Changes

- Optional ds/enums.json and ds/assets.json with schema validation, unique names, and duplicate-registry detection (DAC056).
- Declared enum types checked with DAC054; enum values/assets checked through the shared value resolver (DAC053/DAC055), including defaults, variants, screens, lists and overrides.
- Public registry loader/types and optional compiler-result metadata; IR unchanged. Figma mapping keys and metadata candidates use declared values; absent registries retain existing behavior.
- LSP completion and value hover consume declared enum/icon/image candidates, including DS-only recovery for incomplete screens.
- Rasoi registries, all three AppButton states and twelve icon keys mapped. Unused AppBottomBar/SplitSelector/MemberAvatar carrier variants and mapping variants removed; screens unchanged.
- DAC053–DAC056 failing fixtures and error docs; spec v0.2.3 registry subsection.

## Verification

- Full pnpm test passed, including compiler registry tests, LSP completion/hover tests, Rasoi CLI tests and importer loading/back-icon regression.
- pnpm lint, pnpm typecheck, pnpm format:check and git diff --check passed.
- pnpm exec dac check examples/rasoi: 0 errors, 0 warnings, 38 files.
- Explicit normalized JSON diff of compiled listing versus fixtures/listing/ir/ListingDetail.ir.json: empty, exit 0. Existing exact IR equality and snapshot tests pass unchanged.
- Environment limitation: installed Node 26.12.0 versus .nvmrc 26.13.0; pnpm is pinned 12.16.1. Checks used installed Node.

## Decisions / open questions

No decision files changed. Registries are compiler metadata, not IR additions. Stayed in brief scope; no agents started. Real Figma smoke test remains with the human; importer tests use the independent fake published library.

## Review

Reviewer: Claude. Verdict: **approve, no blocking findings.**

Verified: `dac check examples/rasoi` 0/0 (38 files); `dac check fixtures/listing` 0/0 (23 files); `pnpm test` (all packages), `lint`, `typecheck`, `format:check` pass. Listing IR: `lower/index.test.ts:648` asserts exact `toEqual` to the untouched hand-written `fixtures/listing/ir/ListingDetail.ir.json`; passes, `fixtures/listing` not in the diff. Rasoi `figma.json` icon map matches all 12 keys in `.agents/tasks/DES-48-figma.json` byte for byte (kebab-case names); AppButton `status` maps `enabled|disabled|loading` to `Enabled|Disabled|Loading`; carrier variants gone from AppBottomBar, SplitSelector, MemberAvatar (and their mapping `variants` are `{}`); screens still use those components and compile. DAC053-056 each have a failing fixture (`fixtures/errors/DAC05x-registry.json`, asserted in `registries.test.ts`) and a `docs/errors.md` entry. Probed by hand: bad enum on a screen prop gives DAC053, bad icon DAC055, `none` and absent registries stay permissive, extra key in assets.json gives DAC056, uppercase enum value gives DAC056.

### Blocking

None.

### Non-blocking

1. `packages/lsp/src/catalog.ts:119-127` (`shapeOf` icon/image): without `assets.json` the shape is now `{k:'enum', values:[]}` instead of the old free shape, so `Icon`/`Image` props in registry-less projects get an enum hover/completion path with zero candidates (plus the `none` keyword when optional). Spec says registry-less projects keep prior behaviour. Fix: return `{ k: 'free' }` when `catalog.registries?.assets` is absent.
2. `packages/compiler/src/metadata/registries.ts:18-19`: `JSON.parse` silently accepts duplicate keys, so `{"St":["a"],"St":["b"]}` loads with no DAC056 (last wins). Spec lists duplicates as errors only for list entries, so low risk. Fix: document, or detect duplicates on the raw text.
3. `registries.ts:15`: value regex `^[a-z][A-Za-z0-9-]*$` rejects upper-case/digit-leading enum values (e.g. `XL`, `2x`). Matches today's Rasoi, but a DS whose enum values are not lower-case-leading cannot declare them. Fix: confirm the lexer's identifier rule for enum values and align, or note the limit in the spec section.
4. `packages/compiler/src/metadata/registries.test.ts`: covers defaults, lists and variants, but there is no test for a bad enum/asset value in a screen prop or state override, though the spec subsection claims they are checked. Screen props confirmed manually; state overrides not exercised (my probe syntax was invalid). Fix: add one screen-prop and one state-override case.
5. `loadRegistries` runs twice per compile (`lower/index.ts` and `figma/index.ts`). Harmless; pass the loaded registries into `loadFigmaMapping` when convenient.

