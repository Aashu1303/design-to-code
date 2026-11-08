# Handoff: DES-42 phase 1 (language server core)

Agent: claude (sonnet). Branch `claude/DES-42`. Allowed files only: `packages/lsp/**`, root `tsconfig.json` reference, `pnpm-lock.yaml`.

## What changed

New package `@dac/lsp` (`packages/lsp`), bin `dac-lsp` (tsx shim like `dac`). New deps: `vscode-languageserver` 9, `vscode-languageserver-textdocument`. Nothing else.

- `workspace.ts`: `Project` = files under `ds/` and `screens/` of a root (`.dac` + `.json`), disk plus open-document overrides, cached analysis. `findRoot` walks up from an opened file; `Loose` compiles a stray `.dac` alone.
- `analysis.ts`: runs `compile`, caches `lex`/`parse` per file text, and gives every symbol entry a `key` (see decisions).
- `navigation.ts`: definition, references, rename rules. `semantic.ts`, `outline.ts`, `actions.ts`: semantic tokens, document symbols, quick fixes. `server.ts`: wiring, debounce, diagnostics publishing. Formatting calls `format()`.
- Tests: `src/server.test.ts` (35, in-process JSON-RPC via `src/test-client.ts`), truncated fixture `src/fixtures/ListingDetail.truncated.dac`.

## Decisions made

- **Symbol identity** is recovered from position because the index has no owner field: components, screens, profiles, tokens are global by name; variants are keyed by owner (the component/screen entry adjacent before the `.`, or the last declared owner for declarations); ids and states are keyed by file plus enclosing top-level block. This also keeps component-local pinned ids (README limit in `lower/README.md`) separate from screen ids.
- The index lists a bare id/state name as an extra `token` entry at the same range; the server drops the token entry when a non-token entry shares the range.
- Diagnostics message is `message\nHint: hint`; the hint is also in `data.hint`, which quick fixes read.
- Project discovery: workspace folders with `ds/`/`screens/`, plus walk-up from opened files. Only `ds/` and `screens/` are read (CLI also falls back to all files when neither exists; the server does not).
- Quick fixes: DAC001 (from "Use N leading spaces" / "Remove one leading space"), DAC002, DAC015, and a generic `Replace X with Y.` / `Rename X to Y.` hint parser applied only when X is exactly the flagged text. Today the compiler's hints for DAC004/005/011/014 are generic prose, so the generic fixer is covered by a unit test on the catalog example, not by an end-to-end case.
- File watching is registered only when the client advertises dynamic registration for `workspace/didChangeWatchedFiles`.

## Verified

`pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check` pass. Stdio smoke: `node packages/lsp/bin/dac-lsp.mjs --stdio` answers initialize/shutdown/exit. Recompile of the listing project after one change finishes inside the 100 ms budget test (a few ms in practice).

## Open questions / compiler gaps (worked around, not edited)

1. Token symbols are keyed by leaf name (known, `lower/README.md`): `gap: sm` resolves to both `spacing.sm` and `radius.sm`; go to definition returns both, rename of a token would rename both. Needs canonical token paths from DES-17.
2. Bare names are indexed as tokens even when they are enum values (`fill`); they have no declaration, so definition and rename do nothing, but semantic tokens colour them as tokens. Needs the type catalog (DES-17/18).
3. Layout primitives (`Stack`, `Row`, `List`, `Space`) are not in the index at all, so no hover/definition/rename or `class` colour; they fall to the unresolved-name colour. A `primitive` flag or entries would fix it.
4. Index has no owner for variants or component-local ids; reconstructed by position (fragile if the parser changes name/range layout). An `owner` field on `SymbolEntry` would replace `identify()` in `analysis.ts`.
5. A screen variant (`ListingDetail.empty`) repeating `id: save` and `state saved` is a separate scope from the base screen, so renaming across base and variant does not connect them. Needs extends-aware resolution from the compiler.
6. Profile declaration names appear without a `declaration` entry in some cases (profile in `targets` resolves via `ds/profiles`; fine for the fixture). Not verified for profiles declared in the same file as uses.
7. DAC1xx warnings are not emitted yet (DES-18); the server maps `warning` severity already.

## Later work (not done)

- Phase 2 (hover, completion, colour swatches) after DES-17/18/21.
- More quick fixes once hints become mechanical: DAC003 (move property above child), DAC008-DAC011 and DAC014 (suggest the nearest declared name), DAC019/DAC040-ish "Remove X" fixes, DAC013 (add missing `targets`).
- Workspace folder add/remove events, incremental sync (full-text re-lex today, cheap enough), range formatting, `prepareRename` for tokens declared in JSON (edits JSON key text without quoting changes).
- Rename currently refuses a new name that collides only by key, not across kinds (e.g. a component and screen sharing a name).

## How to verify

```
pnpm --filter @dac/lsp test
pnpm test && pnpm lint && pnpm typecheck && pnpm format:check
node packages/lsp/bin/dac-lsp.mjs --stdio   # speaks LSP on stdin/stdout
```

## Review

(Codex: add findings here.)

### Codex review (2026-11-08, phase 1)

Reviewed `git diff main...HEAD` against the phase-1 brief and AGENTS.md. **Changes requested.** No implementation edits.

1. **Blocking — rename reimplements name grammar and accepts invalid profile names.** `packages/lsp/src/navigation.ts:6-17,53-60` duplicates compiler rules in regexes and checks keywords only against the whole name. Real stdio rename of `ios/iphone-15` to `screen/phone` returns edits to its declaration and target uses; compiler `parse('profile screen/phone\n', ...)` rejects it with DAC036 (reserved profile segment). Validate candidates through compiler lexer/parser APIs, including contextual restrictions, rather than maintaining another grammar. This violates keyword rejection and the explicit compiler-reuse requirement.

2. **Blocking — inherited symbols are disconnected; successful rename breaks the sample.** `packages/lsp/src/analysis.ts:118-123` keys ids/states by physical file/block without inheritance. Definition of `state saved` in the fixture's `ListingDetail.empty.dac` returns `[]`, despite its inherited base state. Renaming base `save` to `bookmark` returns only two edits in `ListingDetail.dac`; applying exactly those changes turns a clean compiler result into DAC031: `State inherited by ListingDetail.empty needs id bookmark, which its replacement tree lacks.` Connect inherited identity using compiler information; reject renames that cannot safely be expressed by the current index. The documented caveat does not meet phase-1 navigation/rename acceptance.

3. **Blocking — open JSON token text does not override disk.** `packages/lsp/src/server.ts:189-195` ignores updates unless the path ends in `.dac`, although projects compile JSON token sources. Open `ds/tokens/spacing.json` with `md` renamed to `renamed`, without saving: definition for `padding: md` still returns the old spacing.json declaration/range from disk. Apply project JSON open-buffer overrides and invalidate analysis just as for DAC files. This is distinct from the documented equal-leaf-name collision.

4. **Blocking — a non-file URI can crash the server.** `packages/lsp/src/convert.ts:17` unconditionally calls `fileURLToPath`; `server.ts:86` repeats this for every open document during diagnostics. Definition for `untitled:Untitled-1` returns internal error -32603. Opening that URI logs ERR_INVALID_URL_SCHEME; a subsequent file diagnostic publication throws from `uriOf()` in the debounce callback, terminating the real server with exit 1. Guard unsupported schemes in notification, request and open-document scanning paths; ordinary untitled buffers must not throw.

5. **Non-blocking — close leaves a loose document's debounce timer alive.** `packages/lsp/src/server.ts:202-205` removes the project and sends `[]`, but does not cancel its timer. Open a nonexistent loose DAC containing `screen X\n  Unknown\n`, immediately close it, then wait 75 ms: real notifications are first `[]`, then stale `[DAC039, DAC004, DAC050]` for the closed URI. Cancel/delete its timer and published state on close. A rapid bad/good/bad burst in an open project correctly published only the final result.

Verification:

- All requested checks pass: `pnpm test` (351 tests, including 35 LSP tests), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`. Installed Node 26.12.0 differs from `.nvmrc` 26.13.0; pnpm is pinned 12.16.1.
- A scratch script spawned `node packages/lsp/bin/dac-lsp.mjs` and drove framed JSON-RPC on actual stdio: initialize/initialized, didOpen/didChange, definition, references, rename, semanticTokens/full, formatting, documentSymbol, codeAction, shutdown/exit. Script and temporary fixture copies were deleted.
- Passed: `go ContactSheet`; base `save` references/two rename edits; rejection of whole keyword `screen`; truncated-fixture definition/highlighting/outline; semantic legend/data indexes and decoded spans (105 ListingDetail tokens); compiler formatting; screen/state outline; DAC015 quick fix after an astral character; DAC open-buffer target declaration override; two independent roots; URI/path handling with percent-encoded spaces.
- Three five-change stdio timing runs with default 75 ms debounce observed approximately 83–97 ms from didChange to diagnostics, all under 100 ms. An open-project burst coalesced to the latest text; compilation is synchronous, so no asynchronous compile result can overtake another.
- UTF-16 checked: `title: "😀", bad: sm` yields LSP comma character 15, matching compiler column 16 (1-based), and quick-fix ranges preserve the emoji. Conversion uses compiler UTF-16 columns; omitted positionEncoding correctly defaults to UTF-16. No encoding mismatch found in these probes.
- Existing compiler token-leaf/owner limitations remain. No compiler, CLI, decision, or phase-2 files changed.

## Fixes (after Codex review, 2026-11-08)

Merged `main` (DES-17) into the branch first; nothing else conflicted.

1. **Rename validation uses the compiler.** `checkNewName` parses a probe snippet in the right context (`profile <n>`, `component <n>`, `variant`, `state`, `id:`, token value) and accepts only when the parser reports no diagnostics (ignoring DAC001 for the empty probe body) and reads back exactly that name. Regexes and the keyword list are gone; `screen/phone` is refused via DAC036. Tests: reserved profile segment, wrong case, single segment.
2. **Inheritance.** ids and states are keyed by the root of the `extends` chain, resolved from the AST (`base` reference to the top-level block, cycle-safe), so a base screen and its variants share them. Definition prefers a declaration on the same screen, else the inherited one (variant's `state saved` goes to the base's `state saved`). Rename updates base and variants. **Dry run:** before returning edits, the server applies them to copies of the sources, recompiles, and refuses if any error code occurs more often than before (`dryRun` in `navigation.ts`). Tests: inherited definition, base rename touches the variant file, dry run on a partial edit set reports DAC031.
3. **JSON buffers.** Open `.json` documents inside a project override disk like `.dac` (stray JSON outside a project is ignored). Test: shifted open buffer moves the token definition.
4. **Non-file URIs.** `toPath` returns undefined for non-`file:` or invalid URIs; every request and notification returns null/[] for them, `uriOf` skips them, and the debounce callback catches errors. Untitled buffers get no features. Test runs all request kinds on `untitled:` and then confirms a real file still gets diagnostics.
5. **Close.** Closing a loose document clears its timer and published state. Test fails without the fix.

DES-17 effects: token symbols are canonical (`spacing.md`) with ranges on the written leaf, so definition no longer hits `radius.sm` for `spacing.sm`, and keyword values are no longer indexed as tokens. Token rename now edits the leaf (placeholder `sm`), across the `color.json`/`color.dark.json` pair when both declare it. Open questions 1 and 2 above are resolved; 3 (primitives not indexed) and 4 (no owner field) stand; 5 is resolved by the extends handling.

Checks: `pnpm test`, `lint`, `typecheck`, `format:check` pass; 43 LSP tests.

## Re-review

Codex, 2026-11-08: **Approved.** Findings 1–5 are resolved; no new blocking or non-blocking findings in this focused re-review. Reviewed the fixes on `claude/DES-42`, including the DES-17 integration. No implementation edits.

Re-ran a deleted scratch script against the actual `dac-lsp` child process over framed stdio JSON-RPC, using temporary copies of the listing fixture:

1. Rename `ios/iphone-15` to `screen/phone` is refused with RequestFailed and the compiler-backed profile validation message.
2. Rename base `save` to `bookmark` returns two edits in `ListingDetail.dac` and one in `ListingDetail.empty.dac`. Applying exactly the returned edits and compiling all project sources yields zero errors. Definition of the variant's inherited `state saved` returns the base `state saved` declaration.
3. Opening an unsaved spacing token JSON buffer with `md` renamed to `renamed` removes the definition for `padding: md`; disk text no longer wins.
4. `untitled:Untitled-1` survives open/change/close and definition, references, prepareRename, rename, outline, formatting, semantic tokens and code-action requests. While it remains open, a real file still publishes DAC004 diagnostics; no crash or diagnostics callback error occurs. Shutdown/exit completes with code 0.
5. Opening and immediately closing a nonexistent loose DAC publishes only empty diagnostics for its URI after waiting 250 ms (beyond the default 75 ms debounce), with no stale error publication.
6. After DES-17, `gap: sm` resolves only to spacing.json. Renaming it to `small` edits the written leaf and spacing uses, leaves radius.json untouched, and recompiles without errors. Renaming `color.secondary` from its JSON declaration updates both color.json and color.dark.json and their uses, and also recompiles without errors.

Verification: `pnpm test` (395 tests, including 43 LSP tests), `pnpm lint`, `pnpm typecheck`, and `pnpm format:check` all pass. Runtime remains Node 26.12.0 versus `.nvmrc` 26.13.0; pnpm is the pinned 12.16.1. Scratch script and temporary fixture directories deleted. Only this handoff file changed; `docs/handoff.md` remains for the lead to update.
