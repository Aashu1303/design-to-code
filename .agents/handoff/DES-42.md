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
