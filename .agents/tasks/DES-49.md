# DES-49: DS format: enum and asset registries

Assignee: codex   Reviewer: claude
Branch: codex/DES-49   Worktree: ../design-to-code-codex-DES-49

## Goal
A design system can't yet declare an enum's values or its icon/image set (spec 3.2.1 and section 13 item 3 call this "DS format, phase 2"). Consequences found on Rasoi (`examples/rasoi`):
- the compiler accepts any value for an enum prop (`selected: bils` compiles)
- the LSP cannot complete enum values or icon names from a declared list
- a Figma `values` map key must already be used somewhere in the DS (DES-47 rule), so AppButton cannot map `disabled`/`loading`, only `Icon/Add` of 12 icons is mapped, and DES-48 added carrier variants to AppBottomBar, SplitSelector and MemberAvatar purely to make values legal.

## Design (keep it small; JSON like the token files)
- `ds/enums.json`: `{ "ButtonState": ["enabled", "disabled", "loading"], ... }`. An enum type used by a prop must be declared here once the file exists.
- `ds/assets.json`: `{ "icons": ["add", "back", ...], "images": [...] }`. `Icon`/`Image` prop values and defaults must come from it once the file exists.
- **Backward compatible:** a project without these files keeps today's permissive behaviour (the listing fixture must compile unchanged unless you choose to add registries to it).
- New catalog codes for unknown enum value / unknown enum type / unknown asset / malformed registry, each with a failing fixture (AGENTS.md) and an entry in `docs/errors.md`. Use the next free numbers after DAC052 (DAC100 is a warning range; don't reuse it).
- Figma mapping: `values` keys are validated against the declared enum values / assets when registries exist (replacing the "already used in the DS" rule in that case).
- Compiler metadata API (`packages/compiler/src/metadata/`) exposes the declared values; LSP completion and hover use them (enum values after `prop:`, icon names for `Icon` props).
- Spec: add a short "DS registries" subsection to `docs/spec.md` and bump the spec version note (v0.2.3).

## Then apply to Rasoi
- Add `examples/rasoi/ds/enums.json` and `assets.json` (12 icons from `.agents/tasks/DES-48-figma.json`, kebab-case: `kitchen`, `pantry`, `bills`, `balances`, `add`, `remove`, `check`, `close`, `back`, `warning`, `info`, `clock`).
- Remove the DES-48 carrier variants that only existed to make values legal (AppBottomBar, SplitSelector, MemberAvatar) if screens don't need them; map every AppButton state (`Enabled|Disabled|Loading`) and all 12 icon keys in `figma.json`.
- Keep `packages/figma-plugin/src/rasoi.test.ts` and `packages/cli/src/rasoi.test.ts` green; add an importer case for `AppButton status: loading` and a non-Add icon.

## Allowed files
- packages/compiler/** , packages/lsp/** , docs/spec.md , docs/errors.md
- examples/rasoi/ds/** (not screens unless a removed variant forces a one-line change), packages/figma-plugin/src/rasoi.test.ts, packages/cli/src/rasoi.test.ts
- fixtures/errors/** for new failing fixtures
- .agents/handoff/DES-49.md

Do not touch `packages/compiler/src/ir/index.ts` or `packages/compiler/src/ir/presentation.ts` (DES-51 edits them), apps/preview or packages/figma-plugin/src outside rasoi.test.ts (another worker is in there).

## Acceptance criteria
- [ ] Registries parsed and validated; new codes with failing fixtures and docs
- [ ] Projects without registries behave exactly as before (listing fixture IR unchanged; prove with a diff)
- [ ] Mapping `values` keys checked against registries when present
- [ ] LSP completion/hover use declared enum values and icon names; tests
- [ ] Rasoi: registries added, carrier variants removed where possible, all button states and 12 icons mapped, importer tests extended
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit, write .agents/handoff/DES-49.md, report with `hc send t1 'DES-49 done: <one line>'`, and stop.
