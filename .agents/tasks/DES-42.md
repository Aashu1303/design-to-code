# DES-42 (phase 1): Language server core

Linear: https://linear.app/design-to-code/issue/DES-42 (phase 1 of 2; phase 2 = hover, autocomplete, colour swatches, after DES-17/18/21)
Assignee: claude   Reviewer: codex
Branch: claude/DES-42   Worktree: ../design-to-code-claude-DES-42

## Goal
New package `packages/lsp`: an editor-independent Language Server Protocol server over stdio for `.dac` files. It reuses the compiler (`parse`, `compile` + symbol index, `format`) and never re-implements language rules.

## Read first
- AGENTS.md
- packages/compiler/src/index.ts (public API), src/lower/README.md and types.ts (`compile`, `SymbolEntry`), src/parser/ast.ts (partial AST, name ranges), src/format/
- packages/cli/README.md (`--json` diagnostic shape) and packages/cli/src/check.ts (how files are collected)
- docs/errors.md (codes, severities, hints)
- fixtures/listing/

## Allowed files
- packages/lsp/** (new package: package.json, tsconfig, src, tests, README with setup for VS Code and Neovim)
- tsconfig.json at the root only to add the project reference, pnpm-lock.yaml for the new deps (`vscode-languageserver`, `vscode-languageserver-textdocument`; nothing else without a reason in the handoff)
- .agents/handoff/DES-42.md (new)

Do not edit packages/compiler/** (DES-17 runs in parallel) or packages/cli/**. If the compiler API lacks something, work around it inside the server and list it under "Open questions".

## Acceptance criteria
- [ ] Server starts over stdio (`dac-lsp` bin, same tsx shim approach as `packages/cli/bin/dac.mjs`); workspace = folders containing `ds/` and/or `screens/`, open-document text overrides disk
- [ ] Diagnostics as you type, debounced, with code, severity, message, hint; under 100 ms per change on the sample project (test with a time budget)
- [ ] Go to definition across files for components, variants, screens in `go`, ids in `state` groups, tokens, profiles in `targets` (from the symbol index); `go ContactSheet` jumps to the `screen` line in ContactSheet.dac (test)
- [ ] Find references and rename for the same names; renaming the `save` id updates the `state saved` group that targets it (test); rename refuses keywords and invalid names
- [ ] Semantic tokens: components, variants, props, tokens, ids, screens, states, actions, keywords, strings, numbers, comments, from what each name resolves to (lexer + symbols)
- [ ] Formatting via `format()`; document symbols outline (screens, states, components, profiles)
- [ ] Half-typed file: highlighting, outline and go-to-definition keep working for the parts that parse (test with a truncated fixture)
- [ ] Quick fixes only where the catalog hint is one clear edit (start with a few, e.g. DAC015 comma, DAC002 tab); list others as later work
- [ ] Tests drive the server through the protocol in-process (no editor needed); README shows VS Code (generic LSP client) and Neovim config
- [ ] `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## Out of scope (phase 2)
- Hover with props/types/defaults and token values, autocomplete, colour swatches (need DES-17/18/21). The VS Code extension (DES-34).

## When done
Commit after each step, run package tests per step and the full checks at the end, write .agents/handoff/DES-42.md, report with `hc send`, and stop.
