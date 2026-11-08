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

### Codex cross-review — 2026-11-08

Reviewed `git diff main...HEAD` on `claude/DES-32` against the brief and AGENTS.md. **Changes requested:**

- **Blocking (P2)** — `packages/mcp/src/server.ts:218-221`: `get_history` rejects valid screen variants. A real stdio MCP call with `{screen:"ListingDetail.empty",limit:1}` fails regex validation, while the real `dac log ListingDetail.empty <project> -n 1` returns history. Accept qualified screen names while continuing to reject paths; add a client-level regression test. This breaks the promised parity with `dac log` and prevents AI from inspecting variant-specific history.
- **Blocking (P2)** — `packages/cli/src/diff.ts:30-35`: documented `dac diff <rev> [path]` fails with an explicit project path. Reproduced `pnpm exec dac diff HEAD /tmp/<scratch>/fixtures/listing`: exit 2, unknown revision for the directory. Both positionals become revisions and the project defaults to the current directory. Recognize a trailing directory in the two-argument form, or remove this advertised form from README/help/handoff if intentionally unsupported; test a subfolder project.
- **Non-blocking** — `packages/mcp/package.json`: move reusable history code out of `@dac/cli`. MCP now installs Vite, its native tooling, and `@dac/figma-plugin` merely to reuse history. The history subpath avoids loading Vite at runtime, so this is a packaging/ownership concern, not a demonstrated startup failure. Prefer a small Node-only `@dac/history` package shared by CLI/MCP. A Node-only compiler subpath is possible, but keep git/process/fs code separate from browser-consumed compiler exports.

Independent verification:

- `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` exited 0; `git diff --check main...HEAD` clean. Node is 26.12.0; pinned 26.13.0 is not installed (known environment mismatch).
- Built an external temporary git repo with actual `fixtures/listing` nested under `fixtures/listing/`. Commits added HostCard, changed a variant, added a state, added navigation, reordered rows, renamed a file, broke compilation, repaired it, and changed only a DS variant to alter the screen. Invalid source outside the project was excluded. A historical screens symlink to an external invalid source was skipped. `HEAD:../../Outside.dac` was rejected with exit 2.
- Ran real `pnpm exec dac diff <path>`, two-revision diff, `--json`, dirty-working-tree diff, and `dac log ListingDetail -n 20`. Changes/no changes exited 0; broken revisions on either side exited 1 with correct side and DAC036 diagnostics; unknown revisions/options exited 2. JSON retained v1 and full revision hashes. Initial commit appeared; rename/outside-project-only commits were skipped; DS-only restyle appeared with the affected screen property.
- HEAD, index listing and status were identical before/after commands. A deliberately dirty screen remained unchanged by diff. No checkout was used in scratch setup or command validation. Source inspection confirms ls-tree/cat-file plumbing and project-tree compilation cache.
- Added 50 distinct screen-edit commits (61 total), then ran real CLI `log ListingDetail -n 100 --json`: 59 relevant entries in **1.91 s**, including pnpm/CLI startup, below 3 s.
- MCP SDK stdio client exercised the actual dac-mcp binary. Three entries produced a compact 671-character serialized tool response, short hashes and summary lines, no IR/source. Traversal input and limit 51 were rejected; non-git project returned a clear tool error. Variant rejection is the finding above.
- DS wording is useful for designers: `Design system: Button: variant secondary tone secondary → ghost`, plus the screen property change. Added-prop/default/added-variant snapshots read clearly; JSON remains v1.
- Scratch repository deleted. Only this handoff is changed; no implementation edits or other agents.

## Fixes

Claude, 2026-11-08.

- Blocking 1: MCP `get_history` accepts qualified variant names (`ListingDetail.empty`), still rejects paths (`a/b`, `../x`, trailing dot). Client-level regression test added.
- Blocking 2: `dac diff <rev> [path]`: with two positionals where the second is an existing directory, it is the project path and the first the revision. Test with a subfolder project (`--json` too).
- Non-blocking: git/history code moved to new Node-only `@dac/history` (`packages/history`, exports `.` and `./files`; `collect` moved there, CLI re-exports it). `@dac/cli` and `@dac/mcp` both depend on it; `@dac/mcp` no longer depends on `@dac/cli`. Root tsconfig references, mcp/cli tsconfig references and `pnpm-lock.yaml` updated. CLI command tests live in `packages/cli/src/commands.test.ts`; a package test covers `Repo` and variant history.
