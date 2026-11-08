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

### Codex cross-review (2026-11-08)

- **Blocking B1 — reject symlinked directory ancestors inside the root** (`packages/mcp/src/write.ts:69-77`, `111-115`). On a temporary listing copy, create `hidden/` and `screens/internal -> ../hidden`, then call `update_screen` for `screens/internal/Hidden.dac` with a valid new screen. The real stdio server returns success and “added Hidden” and writes `hidden/Hidden.dac`, but the next `list_screens` omits Hidden: `readProject` skips directory symlinks. `projectPath` accepts in-root links and the write checks only the final file. A link above a new nested file has the same gap. Reject symlink ancestors before mkdir/write, or consistently canonicalize the write and compiler file set. Add coverage for in-root links as well as out-of-root links.
- **Non-blocking N1 — SIGKILL leaves orphan temporary files** (`packages/mcp/src/write.ts:112-118`). A temporary Node preload killed the real server after writing 20 bytes to its UUID `.tmp` file. The destination stayed byte-identical (atomicity passes), but the partial `.tmp` remained. The catch cannot run on SIGKILL and startup does not clean stale files. Consider recognizable temp names and safe stale-file recovery, or document cleanup. Normal successful writes left no temp files.
- **Non-blocking N2 — variant example/test creates an independent screen** (`packages/mcp/README.md`, `src/write.test.ts`). The example and “creates a screen variant file” test use `screen ListingDetailB`, not an extending variant. Add an example/regression using `screen ListingDetail.review extends ListingDetail`. Actual variant creation from the `.empty` fixture passed in the stdio review.

Verification: `pnpm test`, `pnpm lint`, `pnpm typecheck`, and `pnpm format:check` passed. Node 26.12.0 is installed versus `.nvmrc` 26.13.0. Reviewed `git diff main...HEAD` against the brief and AGENTS.md; implementation changes stay within allowed files.

Real MCP SDK client over stdio, spawning `packages/mcp/bin/dac-mcp.mjs` against temporary listing copies: HostCard insertion via `apply_edit` saved returned formatted source and matching SHA-256; unknown component returned DAC004; syntax error returned DAC001; removing ContactSheet returned cross-file DAC010. All rejected edits preserved their target bytes. New base screen and actual extending screen variant succeeded. Zero/multiple exact matches and stale expectedHash rejected. Paths outside screens/ds, JSON, escaping ../, absolute paths, out-of-root file/directory symlinks, and symlink parents above new nested files rejected. Concurrent same-file calls with the same hash produced one success and one rejection. SIGKILL experiment verified destination atomicity as described above. Temporary client/preload scripts and fixture copies were removed. No implementation files changed.

## Fixes

- **B1:** `saveSource` rejects when any existing segment of the target path (folders or file, in or out of the root) is a symlink, before mkdir/write. Tests: in-root `screens/internal -> ../hidden`, a link above a new nested file; nothing written to `hidden/`.
- **N1:** temp files are `.<name>.dac-tmp-<uuid>`; before writing, stale ones (>60 s old, so a concurrent writer is safe) in the target folder are removed. Test covers stale removed and fresh kept.
- **N2:** README example and a test now use `screen ListingDetail.review extends ListingDetail` (copy of the `.empty` variant file); summary reads `changed ListingDetail`.
- Checks pass (mcp: 25 tests).
