# DES-16 handoff: `dac check`

Branch `claude/DES-16`. Touched only `packages/cli/**` and this file.

## What changed
- `packages/cli/src/check.ts`: `check(args, io, compileFiles = compile)`. Collects `.dac`/`.json` under `ds/` and `screens/` (or everything under path if neither exists; skips `node_modules`, `.git`), passes cwd-relative paths to `compile`, prints `file:line:col: severity CODE: message`, the compiler's `frame`, `  Hint: ...`, then a summary line. Exit 0/1/2.
- `--json`: single stdout line `{ diagnostics: [{ file, range, code, severity, message, hint }], summary: { errors, warnings, files } }`. Contract documented in `packages/cli/README.md`.
- Registered in `commands` in `src/index.ts`, usage text updated.
- `src/check.test.ts`: listing clean < 1 s, text format, JSON shape, discovery fallback, warning with injected diagnostic (exit 0), usage errors (exit 2), table test over every `fixtures/errors/*.dac` (profile `ios/p` added in `ds/`; lower fixtures compare code list, parser fixtures compare code+line+column).

## Decisions
- Diagnostic `file` is whatever path `check` gave `compile` (cwd-relative, `/` separators), so JSON and text agree.
- Text output uses code-point `line:column` from the diagnostic; JSON `range` is UTF-16, as in the compiler.
- Warnings test injects a stub compile via the third parameter because the compiler emits no DAC1xx yet.
- Summary line is printed in text mode only; no output other than JSON in `--json` mode.

## Open questions
- Diagnostics are printed in compiler order (not re-sorted).
- `frame` is omitted from JSON (spec'd shape has none); LSP/MCP derive it from `range`.

## Verify
`pnpm test && pnpm lint && pnpm typecheck && pnpm format:check` all pass. `pnpm exec dac check fixtures/listing` → `0 errors, 0 warnings in 21 files.`

## Review
(pending, Codex)
