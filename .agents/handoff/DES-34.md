# Handoff: DES-34 VS Code extension

Agent: copilot (worker). Branch: `copilot/DES-34`.

## What changed

- Replaced the `packages/vscode` placeholder with a valid VS Code/Cursor extension manifest for `.dac`, including language configuration, format-on-save defaults, restart command, and `dac.serverPath`/`dac.debounceMs` settings.
- Added a thin `vscode-languageclient` stdio client that discovers the repository LSP path, passes debounce initialization options, restarts on a closed server, and shows a visible stopped-server error.
- Added a TextMate grammar covering DAC keywords, properties, strings and escapes, numbers/ratios/sizes/versions, comments, uppercase names, and `@` versions.
- Added packaging/build scripts, VS Code/Cursor README instructions, manifest tests, and a `vscode-textmate` grammar scope test.
- Added required extension dependencies and updated `pnpm-lock.yaml`.

## Decisions

- The workspace package remains named `@dac/vscode`, while `package.mjs` temporarily uses the VS Code-valid unscoped `dac-vscode` manifest name during VSIX packaging and restores the workspace manifest afterward.
- The default server command uses `packages/lsp/bin/dac-lsp.mjs` when opened from this repository, otherwise `dac-lsp --stdio` on PATH.

## Open questions

- The grammar is intentionally lexical-only; all diagnostics, navigation, semantic tokens, outline, formatting, and quick fixes remain in `packages/lsp`.
- `vsce` warns that the repository has no license file; no out-of-scope file was added.

## Verification

- `pnpm --filter @dac/vscode typecheck`
- `pnpm --filter @dac/vscode test`
- `pnpm exec eslint packages/vscode --max-warnings 0`
- `pnpm exec prettier --check packages/vscode`
- `node packages/vscode/package.mjs` successfully produced a VSIX (the generated artifact was removed).

## Review

Reviewer: claude. `pnpm test`, `lint`, `typecheck`, `format:check` all pass. `pnpm --filter @dac/vscode package` builds `dac-vscode-0.0.0.vsix` (15 files, 412 KB); artifact deleted. Verdict: **changes requested**. The scaffold is sound (no language logic in the extension, every feature goes through the server), but the bundle probably does not load in the host, and several grammar and client behaviours miss the acceptance criteria.

### Blocking

1. **ESM bundle will break at activation.** `package.json` has `"type": "module"` and `build.mjs` uses `format: 'esm'`. The bundled CJS `vscode-languageclient` calls `__require("vscode")` (dist/extension.js:6944, 7002, 7055). In an ESM file esbuild's shim has no `require` and throws `Dynamic require of "vscode" is not supported`. Plain `node -e "import('./dist/extension.js')"` already fails at the `vscode` import. Extension-host ESM support also varies by VS Code/Cursor version. Fix: drop `"type": "module"` from the manifest (keep scripts as `.mjs`), build `format: 'cjs'`, `outfile: dist/extension.cjs` or `.js`, and make `main` match.
2. **`UpperCase` names get no scope.** In `syntaxes/dac.tmLanguage.json` `repository.name` is an array, which is invalid and ignored. `ListingDetail`, `Button`, `Stack` and lowercase identifiers tokenize with no scope (checked with vscode-textmate on `go ListingDetail.empty`). Fix: split into two named rules (`upperName`, `lowerName`) and include both.
3. **Ratios are mis-tokenized.** `16:9` becomes `16` `:` `9` because the `-?[0-9]+...` alternative wins before `[0-9]+:[0-9]+`. Put ratio and size alternatives first (or separate rules: ratio, size, number).
4. **Unterminated string swallows the rest of the file.** `string` has `end: "\""` only. Every later line is scoped as a string until the next quote. Spec says one line. Use `end: "\"|$"`. Optionally flag bad escapes (`\q`) with `invalid.illegal`.
5. **Crash handling has no visible error.** `closed: () => ({ action: CloseAction.Restart })` restarts forever and never reaches `State.Stopped`, so the error message never shows on a crash loop. Use the default handler's restart budget (or count crashes) and show the error when it gives up. Also `void client.start()` swallows spawn failures: with no `dac-lsp` on PATH (the default for anyone outside the repo) the user sees nothing. Catch and show `showErrorMessage` with the resolved command and a hint to set `dac.serverPath`.
6. **Restart command is brittle and shows a false error.** `client.stop()` rejects if the client failed to start, so the command throws and never restarts. A deliberate restart also hits `State.Stopped` and pops "language server stopped". Fix: try/catch the stop, dispose the old client, flag intentional stops, and register `onDidChangeState` per client.
7. **Keywords are over-matched.** `\b(?:...)\b` matches inside hyphenated identifiers: `go-back` highlights `go` and `back`, `acme-ds` fine but `on-x`, `as-is` match. Use `(?<![A-Za-z0-9/-])(?:...)(?![A-Za-z0-9/-])`. The list also includes `back`, which the spec says is contextual (`leading: back`); lexer `keywords` has no `back` — remove it to match `packages/compiler/src/lexer/index.ts:8` exactly.
8. **Dist ships test and declaration files and a 1.6 MB map.** There is no `.vscodeignore`; `package.json` `files` is ignored by vsce. The vsix contains `dist/*.test.js`, `*.d.ts`, `extension.js.map`. `tsc -b` also emits into the same `dist/` as the esbuild bundle (collision hazard). Fix: add `.vscodeignore` (or `--allow-star-activation`-free allowlist), set tsconfig to `noEmit` (or a different `outDir`), drop the map from the vsix.
9. **README F5 claim has no backing.** No `.vscode/launch.json` (or `packages/vscode/.vscode/launch.json`) exists, so F5 does nothing. Add one with `extensionDevelopmentPath` and a `preLaunchTask` for `pnpm build`, or remove the claim. README also does not say how to build the vsix path, that `dac-lsp` is not published anywhere (PATH route only works after `pnpm link`/global bin of `@dac/lsp`), or the Cursor command (`cursor --install-extension file.vsix`).
10. **Tests do not meet the AC.** Grammar test tokenizes two hard-coded strings, asserts three scope names with `toContain` on a joined string, and never reads `fixtures/listing/screens/*.dac`. It also hard-codes `node_modules/.pnpm/vscode-oniguruma@2.0.1/...` (breaks on any version bump; use `require.resolve('vscode-oniguruma/release/onig.wasm')`). It would not have caught items 2, 3, 4 or 7. Add: tokenize every listing fixture and assert per-token scopes (keywords equal `keywords` from the compiler lexer, `16:9`, `393x852`, `@3.2`, `-4`, strings with `\"`, trailing comment, UpperCase names, no string scope bleeding to the next line). The manifest test checks only three fields; add `main` exists after build / matches the esbuild outfile, `engines.vscode` vs `@types/vscode`, `configurationDefaults['[dac]'].editor.formatOnSave === true`, grammar and language-configuration paths exist, and language config has no tab settings. There is no test of server path resolution at all (see non-blocking 1).

### Non-blocking

1. **serverPath resolution.** Logic is inline in `extension.ts` with `vscode` imports, so it is untestable. `requirePath` is a pointless wrapper over `existsSync`. `args` ternary is dead code (`['--stdio']` both branches). Only `workspaceFolders[0]` is checked (multi-root misses). A relative `dac.serverPath` is not resolved against the workspace. `.mjs` is run as an executable (relies on shebang and the exec bit; fails on Windows) — spawn via `process.execPath` for `.mjs`/`.js`, or use `TransportKind.stdio` with `module`. Extract a pure `resolveServer(config, folders, exists)` and unit test it.
2. **Settings do not apply live.** Changing `dac.serverPath` or `dac.debounceMs` needs a manual restart; add `onDidChangeConfiguration` restart (or `workspace/didChangeConfiguration`).
3. **Document selector** is `scheme: 'file'` only; untitled and remote/virtual `.dac` files get no server.
4. **Language configuration.** `increaseIndentPattern` only matches a bare keyword (`screen`, `props`), not `screen ListingDetail` or `variant primary`; `onEnterRules` covers typing but not reindent. Elements with only properties never indent after a `Name` line when followed by a trailing comment. `editor.detectIndentation` is not set to `false` in `[dac]`, so a file with tabs or 4-space content overrides the 2-space default; add `"editor.detectIndentation": false`. `autoClosingPairs` for `"` fires inside comments (add `notIn: ["comment"]` and `notIn: ["string"]`); `<`/`>` missing from `brackets` (slot types). No `wordPattern` for hyphenated identifiers, so double-click selects half of `photo-1`.
5. **Format on save** is correctly scoped to `[dac]`. Consider `editor.defaultFormatter` set to this extension id so another installed formatter cannot win.
6. **Package metadata.** `"license": "MIT"` with no LICENSE file (vsce warns); no `icon`; `publisher` is a placeholder. `package.mjs` mutates `package.json` in place to rename the package (restored in `finally`, but a SIGKILL leaves it dirty; Windows path `./node_modules/.bin/vsce` fails). Prefer `vsce package` with a copied manifest in a temp dir, or document why the scope rename is needed.
7. **Lockfile (+950 lines, ~97 packages).** Nearly all of it is the `@vscode/vsce` tree (azure-devops-node-api, jsonwebtoken, typed-rest-client, marked, etc.). That is correct: `@vscode/vsce` is already in `devDependencies`, as required. `vscode-languageclient` is the only runtime dependency (and is bundled, so could also be a devDependency since vsce runs with `--no-dependencies`). `vscode-textmate`/`vscode-oniguruma` are test-only devDeps, fine. `esbuild` is shared in the repo. No unneeded dependency found.
8. **Delegation check.** `extension.ts` registers no providers; diagnostics, definition, references, rename, semantic tokens, symbols, formatting and code actions all come from the server via `LanguageClient`. No language logic in the extension. The grammar is lexical only, which is acceptable.

## Fixes

Claude took over from the stopped Copilot working tree, kept its correct changes, finished the rest.

Blocking: 1 CJS bundle (`dist/extension.js`, no `"type": "module"`); 2 `upperName`/`lowerName` rules; 3 ratio/size before number; 4 string ends at `$`, bad escapes `invalid.illegal.escape.dac`; 5 restart budget (3) then visible error, `start()` failure shows error with resolved command and `dac.serverPath` hint; 6 restart command swallows stop failure, disposes old client, `intentionalStop` flag; 7 keyword lookarounds, `back` removed (list equals compiler `keywords`); 8 `.vscodeignore` (no tests, d.ts, map, tsbuildinfo, `.vscode`), tsconfig `noEmit`; 9 `.vscode/launch.json` + build task, README F5/Cursor/`dac-lsp` not published; 10 tests rewritten (below).

Non-blocking: 1 pure `resolveServer(configured, folders, exists, nodePath)` in `server-path.ts` (all workspace folders, relative paths resolved, `.mjs`/`.js` spawned via `process.execPath`) plus tests; 2 restart on `dac.serverPath`/`dac.debounceMs` change; 4 `detectIndentation: false`, `autoClosingPairs` `notIn` comment/string, hyphen-aware `wordPattern`, `<>` brackets, `increaseIndentPattern` matches header lines (`screen X`, `component X native`, `variant primary`, `state saved`) and `Name # comment`, and no longer indents inline `on tap: ...`.

Tests: grammar test uses `require.resolve` for onig.wasm; asserts per-token scopes (keywords == compiler `keywords`, hyphenated names not keywords, `16:9`, `393x852`, `@3.2`, `-4`, escapes, trailing comment, UpperCase names, no string bleed) and tokenizes every `fixtures/listing` file. Manifest test checks main/build outfile, cjs, grammar and config paths, engines vs `@types/vscode`, format on save, and indent regex on sample lines.

Not done (left as-is): non-blocking 3 (selector already `{ language: 'dac' }`, so untitled works), 5, 6 (LICENSE/icon/publisher, `package.mjs` in-place rename). Verified: `pnpm test`, `lint`, `typecheck`, `format:check`, `pnpm --filter @dac/vscode package` (7 files, 141 KB; artifact deleted).
