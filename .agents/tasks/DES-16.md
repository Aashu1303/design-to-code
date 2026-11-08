# DES-16: CLI `dac check` with line-level errors

Linear: https://linear.app/design-to-code/issue/DES-16
Assignee: claude   Reviewer: codex
Branch: claude/DES-16   Worktree: ../design-to-code-claude-DES-16

## Goal
The first user-facing command: compile a project with `compile()` from `@dac/compiler` and report problems the way docs/errors.md shows them, plus a `--json` shape the language server (DES-42) and MCP will consume.

## Read first
- AGENTS.md
- docs/errors.md (catalog v0.3: diagnostic format, frames, hints, severities; DAC1xx are warnings)
- packages/compiler/src/lower/ (README, types.ts: `compile(files)` takes `.dac` sources and DTCG `.json` token files) and src/diagnostics.ts
- packages/cli/ (DES-15: `run(argv, io)`, `commands` map, `bin/dac.mjs`)
- fixtures/listing/ (sample project: `ds/` and `screens/`), fixtures/errors/ (`*.dac` + `*.expected.json`)

## Allowed files
- packages/cli/** (add a `check` command and tests; no new dependencies)
- .agents/handoff/DES-16.md (new)

Do not edit packages/compiler/** (DES-17 runs in parallel). If `compile()` lacks something you need, stop and report.

## Acceptance criteria
- [ ] `dac check [path]` (default `.`) collects `ds/**` and `screens/**` (`.dac` and token `.json`; if neither folder exists, all `.dac`/`.json` under path), runs `compile`, prints every diagnostic as `file:line:col: severity CODE: message`, the code frame and `Hint:` exactly as docs/errors.md shows, with paths relative to the cwd
- [ ] Exit 0 when there are no errors (warnings allowed), 1 on errors, 2 on usage errors
- [ ] `--json` prints `{ diagnostics: [{ file, range, code, severity, message, hint }], summary: { errors, warnings, files } }` and nothing else on stdout; document the shape in packages/cli/README.md as the contract for DES-42/MCP
- [ ] fixtures/listing checks clean with exit 0 in under 1 second (test with a time budget)
- [ ] Every fixtures/errors case produces exactly its expected codes through `dac check` (table-driven test; reuse the fixture conventions the compiler tests use, read-only)
- [ ] Warnings print with severity `warning` and don't change the exit code (test with an injected or real DAC1xx diagnostic)
- [ ] `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## Out of scope
- Watch mode, LSP, new compiler checks.

## When done
Commit on your branch, write .agents/handoff/DES-16.md, report with `hc send`, and stop.
