# DES-32 — `dac diff`, `dac log`, MCP `get_history`

Worker: Claude. Branch `claude/DES-32`. Ready for Codex cross-review.

## What changed

- **DS component wording** (`packages/compiler/src/diff/text.ts`): `component-changed` now prints one line per change, derived from the existing `before`/`after` payloads, e.g. `Button: variant added ghost`, `Button: variant primary label "Go" → "Next"`, `HostCard: prop added bio (text)`, `X: default label "A" → "B"`, `slot changed`, `layout changed`. **JSON contract v1 unchanged** (no new fields). Text no longer guarantees one line per change; the fixture test now asserts `>=`. Snapshots updated.
- **`packages/cli/src/history.ts`**: `Repo` reads revisions with `git rev-parse` / `ls-tree -r -z --full-tree` / one `cat-file --batch` per revision; no checkout. Works when the project is a subfolder (`--show-prefix`). Compiled sides cached by tree hash of the project folder, blobs by hash. `GIT_*` env stripped; revisions starting with `-` rejected; symlinks and submodules in trees skipped. `screenHistory`, `formatHistory`.
- **`dac diff [<a> [<b>]] [--json] [path]`**: forms `[path]`, `<rev> [path]`, `<a> <b> [path]`. JSON = v1 plus `revisions: {before, after}` (full hashes, `after: null` for the working tree). Exit 0/1/2 as briefed; a failing side is named on stderr with its diagnostics.
- **`dac log <Screen> [path] [-n N] [--json]`**: semantic diff against first parent, filtered to that screen. Summary 1-3 lines (`+N more changes`). First commit diffs against an empty project.
- **MCP `get_history(screen, limit≤50)`**: compact JSON `{screen, commits:[{commit,date,author,subject,changes[],compiles?}]}`. Screen name is regex-validated, no paths accepted; outside git returns `error: ... not inside a git repository.`
- README sections in `packages/cli` and `packages/mcp`.

## Decisions / things to review

- Shared code lives in `@dac/cli` (`./history` export); `@dac/mcp` now depends on `@dac/cli` (workspace) with a tsconfig reference. **`pnpm-lock.yaml` changed** (one workspace link); lead may regenerate.
- Uncomparable commits (this revision or its parent doesn't compile) are listed with `compiles: false` only if the screen exists on the side that compiles; they are not silently skipped, because the screen may have changed.
- `dac log` matches the resolved screen name exactly; changes to a variant (`ListingDetail.empty`) do not count for `ListingDetail` unless the base screen's resolved design changes.
- Merge commits are diffed against their first parent only; renamed files are not a design change (compare is on compiled IR). Screen renames still appear as remove + add (DES-31 limitation).
- A lone `dac diff <x>` that is a directory is the path, otherwise a revision compared with the working tree.

## Verification

- `pnpm test` (compiler 325, cli 83, mcp 27, lsp 43, figma-plugin 21, preview 23, vscode 1), `pnpm lint`, `pnpm typecheck`, `pnpm format:check` all pass.
- Tests build temporary git repos (project in a `design/` subfolder): add HostCard, variant change, add state, add navigation, reorder, docs-only commit, renamed file, broken revision then fix, DS-only change that alters the screen, first commit, bad revision, not a git repo, working tree untouched. Perf test: 50 commits, `dac log` asserted < 3 s (runs far below that).
- Focused: `pnpm --filter @dac/cli exec vitest run src/history.test.ts`.

## Review
