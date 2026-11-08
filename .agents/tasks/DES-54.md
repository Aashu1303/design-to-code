# DES-54: VS Code extension 0.1.0: bundled language server, new syntax

Assignee: copilot   Reviewer: claude
Branch: copilot/DES-54   Worktree: ../design-to-code-copilot-DES-54

## Goal
`packages/vscode` (built in DES-34, version 0.0.0) is installed in the human's Cursor and VS Code but is stale, and it only finds the language server inside this repo (`packages/lsp/bin/dac-lsp.mjs`) or on PATH. An org design repo that only contains `.dac` files (the product goal; see `examples/rasoi`) gets highlighting but no diagnostics, hover or completion. Update it:

1. **Bundle the language server** into the extension: esbuild-bundle the `packages/lsp` server entry (and `@dac/compiler`) to `dist/server.js` (CJS, node platform). Start it with VS Code's own Node (`TransportKind.ipc` or `node` module options of `vscode-languageclient`), so no Node or PATH setup is needed. Resolution order: `dac.serverPath` setting → workspace `packages/lsp/bin/dac-lsp.mjs` (keeps dev in this repo on live source) → bundled server. Update `server-path.ts` and its tests; the output channel label must say which one is used.
2. **Grammar** (`syntaxes/dac.tmLanguage.json`): add decision 0007 syntax (`parts` block in native components; `on tap <part>: <action>`, read `docs/decisions/0007-actions-on-native-component-parts.md`) and check every construct in `docs/spec.md` v0.2.3 (screen variants `screen A.b extends A`, `profile`, `state`, `variant`, sizes, ratios, tokens). Extend the existing grammar tests (vscode-textmate) with the new constructs and a full Rasoi screen.
3. **JSON schemas for DS files**: contribute `jsonValidation` so `ds/figma.json`, `ds/enums.json` and `ds/assets.json` get validation and completion in the editor. Generate the schemas from the compiler's Zod schemas (`FigmaMapping` and the DES-49 registry schemas; Zod v4 `z.toJSONSchema`) at build time into `dist/schemas/`.
4. Version `0.1.0`; README: what is new, settings, that the server is bundled; a `CHANGELOG.md`.
5. `pnpm --filter @dac/vscode package` produces a `.vsix` that contains `dist/server.js` and the schemas; check the vsix size and list its files in the handoff (`unzip -l`).

## Allowed files
packages/vscode/** , .agents/handoff/DES-54.md. Do not touch packages/lsp or packages/compiler source (DES-52 is editing them); import from them only.

## Acceptance criteria
- [ ] Bundled server starts and answers initialize over stdio/ipc in a test (spawn `dist/server.js`, send initialize, get capabilities)
- [ ] Server resolution order tested
- [ ] Grammar tests cover parts, part actions and a full Rasoi screen
- [ ] Schemas generated and contributed; a test validates `examples/rasoi/ds/figma.json` against the generated schema
- [ ] `.vsix` builds; contents listed in the handoff
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit, write .agents/handoff/DES-54.md, report with `hc send t1 'DES-54 done: <one line>'`, and stop. The lead installs the vsix into Cursor and VS Code after merge.
