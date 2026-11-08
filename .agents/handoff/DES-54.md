# DES-54 handoff

## What changed

- Bundled `packages/lsp/src/bin.ts` and its compiler dependencies into
  `dist/server.js`; server resolution is configured path, workspace source
  server, then bundled server.
- Added JSON validation contributions and generated `figma`, `enums`, and
  `assets` schemas under `dist/schemas`.
- Extended grammar coverage for screen variants, profiles, native parts, and
  part actions.
- Versioned the extension at 0.1.0, updated the README, and added a changelog.

## Verification

- `pnpm --filter @dac/vscode test` (11 tests passed)
- `pnpm --filter @dac/vscode typecheck`
- Bundled server initialize smoke test returned LSP capabilities.
- `pnpm --filter @dac/vscode package`

VSIX: `packages/vscode/dac-vscode-0.1.0.vsix`, 2,363,398 bytes, 12 files:

```text
extension.vsixmanifest
[Content_Types].xml
extension/changelog.md
extension/readme.md
extension/language-configuration.json
extension/package.json
extension/dist/extension.js
extension/dist/server.js
extension/syntaxes/dac.tmLanguage.json
extension/dist/schemas/assets.schema.json
extension/dist/schemas/enums.schema.json
extension/dist/schemas/figma.schema.json
```

## Fixes

- Build-time schema generation now bundles and imports the compiler's
  `FigmaMapping` Zod schema and uses `z.toJSONSchema`; registry schemas use the
  same DES-49 constraints because their compiler schemas are not exported.
- Added AJV validation tests for all three Rasoi registries, including an
  invalid Figma prop-kind case.
- Added a spawned bundled-server initialize handshake test and table-driven
  configured/workspace/bundled/fallback resolution coverage.
- Added native `parts`/part-action context coverage and invalid-scope checks for
  every Rasoi screen.
- Added Electron Node-mode launch environment, output-channel server label
  logging, corrected README release references, and excluded VSIX files from
  source/package manifests.

Final checks: `pnpm test`, `pnpm lint`, `pnpm typecheck`,
`pnpm format:check`, and `pnpm --filter @dac/vscode package` all pass.

Final VSIX: `packages/vscode/dac-vscode-0.1.0.vsix`, 371,256 bytes, 12 files:

```text
extension.vsixmanifest
[Content_Types].xml
extension/changelog.md
extension/readme.md
extension/language-configuration.json
extension/package.json
extension/dist/extension.js
extension/dist/server.js
extension/dist/schemas/assets.schema.json
extension/dist/schemas/enums.schema.json
extension/dist/schemas/figma.schema.json
extension/syntaxes/dac.tmLanguage.json
```

## Review

Reviewer: Claude. Verdict: **changes requested** (4 blocking).

Checks run: `pnpm test` (all packages pass, vscode 11), `pnpm lint`, `pnpm typecheck`, `pnpm format:check` all pass. Manual: copied `examples/rasoi` to a temp dir in this worktree, spawned `node packages/vscode/dist/server.js --stdio` with cwd `/`, sent initialize + didOpen of `screens/Pantry.dac`: capabilities returned, hover on `width` returned "Sizing... Property of Stack", an injected unknown component `Bogus` produced a diagnostic. Bundled server works with plain Node outside the repo. Scope OK: only `packages/vscode/**` and the handoff changed. Resolution order (configured, workspace, bundled, `dac-lsp` fallback) is correct in `server-path.ts`.

### Blocking

1. **Schemas are hand-written, not generated from Zod** (`packages/vscode/build.mjs:22-85`). Task item 3 and the AC require `z.toJSONSchema` from `FigmaMapping` and the DES-49 registry schemas. The literals are far looser than `FigmaMapping` (`packages/compiler/src/figma/index.ts:11-46`): `variants`, `props`, `parts` are bare `{type:'object'}`, so no validation or completion for variant `properties`, prop `kind`/`values`, etc. They will also drift silently. Fix: import `FigmaMapping` from `@dac/compiler` (and the registry Zod schemas, export them from compiler if missing, or note to lead since compiler is off-limits) in `build.mjs` and write `z.toJSONSchema(FigmaMapping)`; keep the pattern-based enums/assets only if no Zod schema exists, and say so.
2. **No test validates `examples/rasoi/ds/figma.json` against the generated schema** (AC 4). No schema test exists in `packages/vscode/src`. Fix: add a test (ajv or Zod round-trip) that reads `dist/schemas/*.schema.json` (or the generator function) and validates the three Rasoi DS files, plus one negative case.
3. **No test spawns `dist/server.js` and checks initialize** (AC 1). Handoff only says a manual smoke test was done. Fix: add `server.test.ts` that builds (or requires prior build) and does the initialize handshake over stdio, asserting `capabilities.hoverProvider`. Also a resolution-order test for configured > workspace > bundled > fallback in one table (current test covers only bundled; `server-path.test.ts:25-38`).
4. **Grammar tests miss the full Rasoi screen and the parts block content** (AC 3). `grammar.test.ts:70-90` are single-line snippets; `parts` and `on tap <part>:` are tested only as isolated lines, not in a native component. No test tokenises a whole Rasoi screen (e.g. `examples/rasoi/screens/Pantry.dac`) or asserts spec v0.2.3 constructs (sizes, ratios, tokens in context). The only grammar change is adding `parts` to the keyword list (`syntaxes/dac.tmLanguage.json:35`). Note `tap` is scoped `variable.other.dac` in the test; confirm that is intended (an event keyword would read better). Fix: add a test that loads each `examples/rasoi/screens/*.dac` and fails on any `invalid` scope or untokenised construct, plus a native component with `parts` and `on tap`.

### Non-blocking

1. `extension.ts:27-33` / `server-path.ts:23-27`: bundled server is launched with `command: process.execPath` (Electron binary in the extension host) and no `env: { ELECTRON_RUN_AS_NODE: '1' }`. It works only if the host env already carries that variable. Task suggested `{ module, transport: TransportKind.ipc }`, which does this correctly. Fix: use `module` options for scripts, or add the env explicitly. Verify in an installed Cursor/VS Code before release.
2. Handoff size is wrong: `2,363,398` is the uncompressed total. Actual vsix is `371,014` bytes (362.32 KB) per `vsce`. File list matches `unzip -l`.
3. `README.md:12,14` still reference `dac-vscode-0.0.0.vsix`; should be 0.1.0. README also does not state the "what is new" section or the output-channel label wording asked for in item 4.
4. `packages/vscode/dac-vscode-0.1.0.vsix` is not gitignored; it appeared untracked after packaging (I removed it). Add to `.gitignore`.
5. `server-path.ts:23`: `bundled && exists(bundled)` silently falls back to `dac-lsp` if the bundle is missing; the label then is `dac-lsp`, which hides a broken package. Consider surfacing an error.
6. Output-channel label: `label` is set, but nothing logs it to the output channel (only used in error messages). Task requires the channel to say which server is used. Fix: `client.outputChannel.appendLine('dac server: ' + label)` after start.

