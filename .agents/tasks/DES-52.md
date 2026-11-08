# DES-52: Actions on parts of a native component (decision 0007)

Assignee: codex   Reviewer: claude
Branch: codex/DES-52   Worktree: ../design-to-code-codex-DES-52

## Goal
Implement `docs/decisions/0007-actions-on-native-component-parts.md`. Read it and both positions in `.agents/rfc/0003-actions-on-native-component-parts.md` first; where they differ, the decision wins (strict validation, `go` always pushes, exact layer paths, no fuzzy name search).

## Scope
1. **Spec** (`docs/spec.md` v0.3.0): `parts` block on native components (sections 3.2.x), `on <trigger> <part>:` (section 6), state overrides by `(trigger, part)` (section 7), EBNF (section 10). Amend decisions 0005 item 2 and 0006 item 1 by adding one line each that points to 0007 (allowed: 0007 is the resolved decision).
2. **Compiler**: parser/lexer, lowering, formatter, symbols; IR: interaction `part?: string`, native component `parts: string[]`, explicit IR version bump and schema update; diff identity `(element id, trigger, part)`. New catalog codes (next free after DAC056) with failing fixtures and `docs/errors.md` entries: undeclared part, part on a component without parts, duplicate part declaration, duplicate `(trigger, part)`, bare and part actions mixed for one trigger, `extends` changing parts.
3. **LSP**: complete part names after `on tap `, hover shows a component's parts, rename of a part not required.
4. **MCP**: DS description exposes parts.
5. **Mapping** (`packages/compiler/src/figma`): per component `"parts": { "<part>": { "path": ["<layer>", ...] } }`, exact component-relative child-name segments; DAC052 for unknown part keys. A declared part without a mapping is fine at compile time; an authored action on an unmapped part is an export interaction gap.
6. **Figma plugin**: attach reactions to the resolved descendant of the instance (unique match per segment in the final instance after props/variants; never detach); group reactions by resolved node; remove DAC-owned part reactions that disappear on re-export (including unchanged frames); report missing/ambiguous targets as interaction gaps in the run report, never move them to the root. Include the mapping in the frame content hash.
7. **Preview**: a placeholder of a component with part actions shows one labelled button per part that has an action; tapping runs it (no double navigation with a bare action, which can't coexist anyway). Keyboard accessible.
8. **Rasoi acceptance** (`examples/rasoi`): real Figma layers (read from the published library):
   - `AppBottomBar` parts `kitchen`, `pantry`, `bills`, `balances` → paths `["item/Kitchen"]`, `["item/Pantry"]`, `["item/Bills"]`, `["item/Balances"]`
   - `AppTopBar` part `back` → `["back"]` (exists in the `Back=true` variant only; resolution happens after variant switch)
   - `ConfirmDialog` parts `cancel`, `confirm` → `["actions", "Cancel button"]`, `["actions", "Confirm button"]`
   - Screens: bottom bars get `on tap pantry: go Pantry`, `on tap bills: go Bills`, `on tap balances: go Balances` (omit the current tab; no Kitchen screen exists, so no kitchen action); BillDetail top bar uses `on tap back: back` instead of the bare action; DeleteBill uses `on tap cancel: back` and `on tap confirm: go Bills`.
   - Extend `packages/figma-plugin/src/rasoi.test.ts`: the mock library gets these layers; reactions land on `item/Bills` etc., the dialog buttons and the back frame; a re-export after removing one action removes its reaction.
9. Also fix the DES-49 review leftover: add one registry test for a bad enum value in a screen prop and one in a state override (`packages/compiler/src/metadata/registries.test.ts`).

## Allowed files
packages/compiler/**, packages/lsp/**, packages/mcp/**, packages/figma-plugin/src/**, apps/preview/src/**, docs/spec.md, docs/errors.md, docs/decisions/0005-component-model.md and 0006-*.md (one pointer line each), fixtures/errors/**, examples/rasoi/**, .agents/handoff/DES-52.md

## Acceptance criteria
- [ ] Spec, decisions pointers, IR version and schema updated
- [ ] All new codes with failing fixtures and docs; existing fixtures and listing IR unchanged apart from the IR version field
- [ ] LSP completion/hover for parts; MCP exposes parts; tests
- [ ] Plugin reactions on part layers, cleanup on re-export, gaps reported; tests
- [ ] Preview part buttons work in prototype mode; tests
- [ ] Rasoi: all tabs, dialog buttons and back arrow wired; `dac check` 0/0; importer test extended
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit, write .agents/handoff/DES-52.md, report with `hc send t1 'DES-52 done: <one line>'`, and stop.
