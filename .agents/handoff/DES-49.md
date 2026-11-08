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

Pending lead-assigned Claude cross-review. Lead owns merge, shared docs/handoff.md and Linear updates.
