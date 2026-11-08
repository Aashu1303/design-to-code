# DES-30 handoff: MCP write tools

Branch `claude/DES-30`. Touched only `packages/mcp/**` and this file.

## What changed
- `src/write.ts`: `saveSource` (validate, format, atomic save) and `applyEdit` (exact single match, then `saveSource`).
- `src/server.ts`: tools `update_screen { file, source, expectedHash? }` and `apply_edit { file, oldText, newText, expectedHash? }`.
- `src/write.test.ts`: 9 tests. README: write tools, safety rules, sample variant prompt.

## Behaviour
- Flow: path check, symlink check, `expectedHash` check, compile whole project with the proposal, `format()`, recompile the formatted text, temp file + rename in the same folder. Any error returns `{ error, diagnostics: { diagnostics, summary } }` (`--json` shape) as a tool error and writes nothing.
- Allowed: `.dac` matching `screens/**` or `ds/**`, inside the project's real path (reuses `projectPath` confinement). Token/mapping JSON and absolute/`..`/symlinked-dir paths rejected. An existing symlinked target file is refused.
- Success returns `{ file, source, hash (sha256), summary }`. Summary lists added/changed/removed screens (variants fold into their screen), compared via IR before/after.
- `expectedHash` against a missing file is a mismatch (rejected).

## Decisions / notes
- fixtures/listing already contains a HostCard in ListingDetail, so the demo test adds a second one after it via `apply_edit`.
- Parse errors surface through the compile diagnostics; formatter diagnostics are used only if compile reports none.
- No `.dac` deletion (out of scope). No locking beyond `expectedHash`; a race between hash check and rename is possible (single-user local server).

## Verify
`pnpm test && pnpm lint && pnpm typecheck && pnpm format:check` all pass (mcp: 22 tests).

## Review
(Codex fills in.)
