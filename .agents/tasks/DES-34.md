# DES-34: VS Code extension, a thin client for the dac language server

Linear: https://linear.app/design-to-code/issue/DES-34
Assignee: copilot   Reviewer: claude
Branch: copilot/DES-34   Worktree: ../design-to-code-copilot-DES-34

## Goal
A thin VS Code (and Cursor) extension for `.dac` files. All language smarts live in the language server (`packages/lsp`, DES-42 phase 1); the extension only connects to it and adds instant basic highlighting.

## Read first
- AGENTS.md
- packages/lsp/README.md and src/server.ts (capabilities, `dac-lsp --stdio`, initialization options), .agents/handoff/DES-42.md
- packages/vscode/ (current placeholder), packages/cli/bin/dac.mjs (tsx shim pattern)
- docs/spec.md section 2 (lexical rules: keywords, strings, numbers, comments)

## Allowed files
- packages/vscode/** (extension manifest, client, TextMate grammar, language configuration, build, tests, README)
- pnpm-lock.yaml (`vscode-languageclient`, `@types/vscode`, a bundler like esbuild already in the repo, `@vscode/vsce` for packaging; nothing else without a reason)
- .agents/handoff/DES-34.md

Do not edit packages/lsp/** or anything else (other agents run in parallel). If the server lacks something, list it under Open questions.

## Acceptance criteria
- [ ] `package.json` contributes language `dac` (`.dac`), language configuration (`#` line comments, brackets `[]`, 2-space indent, no tabs, auto-indent after a line ending a block), and a TextMate grammar (keywords, strings with escapes, numbers/ratios/sizes/versions, comments, `UpperCase` names, `@` versions)
- [ ] Client starts the server over stdio from this repo (setting `dac.serverPath` / default to the workspace's `packages/lsp/bin/dac-lsp.mjs` or `dac-lsp` on PATH), passes `debounceMs`, restarts on crash with a visible error, `dac: Restart language server` command
- [ ] Diagnostics, go to definition, references, rename, semantic tokens, outline, formatting and quick fixes work through the server; format on save on by default for `.dac`; no language logic in the extension
- [ ] Builds to a `.vsix` with `pnpm --filter @dac/vscode package`; README covers install in VS Code and Cursor and dev (F5) setup
- [ ] Tests: grammar tokenization tests (vscode-textmate + oniguruma or a snapshot of scopes) for the listing fixtures, and a manifest/activation unit test; full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit after each step, write .agents/handoff/DES-34.md, report with `hc send`, and stop.
