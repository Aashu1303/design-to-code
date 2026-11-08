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

### Codex review (2026-11-08)

No blocking findings in `git diff main...HEAD`; changes stay within the brief's allowed files and preserve the IR/compiler boundary.

- **Non-blocking — warning integration limitation:** the compiler currently emits no DAC1xx diagnostics, so a real warning cannot be produced through `pnpm exec dac check`. Independently exercised `check()` with the catalog's exact DAC100 diagnostic: text matches byte-for-byte, exit is 0, and JSON parses with one warning. The existing injected-warning test covers the same boundary; no compiler edits requested in this ticket.
- **Non-blocking — verification environment:** installed Node is 26.12.0, versus 26.13.0 in `.nvmrc`; pnpm is the pinned 12.16.1. All requested checks passed on the installed runtime.

Verification performed independently:

- `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`: all exit 0 (316 tests total, including 58 CLI tests).
- Actual subprocess `pnpm exec dac check fixtures/listing`: exit 0, `0 errors, 0 warnings in 21 files.`, approximately 0.17 seconds including process startup.
- Actual subprocess `pnpm exec dac check --json` on each of all 43 error fixtures, isolated with the compiler convention's `ios/p` profile: exit 1 and exactly expected diagnostic codes (and locations for parser expectations); stdout parses directly as JSON.
- Actual subprocesses on an empty directory: exit 0 and zero files; missing path: exit 2, empty stdout, explanation on stderr; directory without `ds/` or `screens/`: fallback discovers the source and reports its diagnostic. Text and JSON both work with directory paths containing spaces and report cwd-relative source paths.
- Byte comparison of 12 actual compiler/CLI catalog examples (DAC034–DAC040, DAC042–DAC045, DAC048), supplying the required profile context: exact diagnostic header, frame, caret span, and `  Hint:` line after substituting only the cwd-relative filename; text summary checked separately.
- Independently injected all 52 exact diagnostic text blocks from `docs/errors.md` into `check()` and compared the emitted diagnostic strings byte-for-byte, including DAC100 and multi-digit line gutters. Every block matches. This checks CLI rendering of the catalog; it does not claim the compiler generates every catalog message verbatim.
