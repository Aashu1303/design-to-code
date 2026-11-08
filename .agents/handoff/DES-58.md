# DES-58 handoff

Worker: Codex. Branch: `codex/DES-58`. Rebased onto main through `ef87edb` (Node-first runner bootstrap). Ready for Claude cross-review; no push or GitHub release performed.

## What changed

- Added independent component release tooling: `pnpm release <component> <version>` checks a clean tree, changes only that component's version sources/changelog, commits, creates an annotated local tag, and prints the push command.
- Added `packages/dist-cli`: bundled `dac`, `dac-lsp`, and `dac-mcp`, prebuilt preview, README and MIT license. No runtime dependencies, workspace resolution or tsx; preview uses localhost HTTP/SSE, the existing live compiler/history handlers, and filesystem watching instead of runtime Vite.
- Added Figma zip and Zed tar packaging scripts, component changelogs, `scripts/{build-release,smoke-release,release-info,releases}.mjs`, release workflow, install links and `docs/releasing.md`.
- Release workflow validates exact checked-out tag, versions and dated changelog; runs all checks; builds/smokes requested component; publishes with `gh`. Runner selection matches main's any-online-self-hosted picker and Node-first bootstrap, with ubuntu fallback. Only stable CLI marks Latest. Optional `RELEASE_REPO` requires `RELEASE_TOKEN` for an external destination; external publication doesn't push source history.
- Root formatting now covers release scripts/workflow. Generated release notes are ignored.

## Build commands and local artifact sizes

| Component | One-command build | Artifact | Bytes |
| --- | --- | --- | --- |
| CLI | `pnpm --filter dac-cli package` | `dist/dac-cli-0.1.0.tgz` | 782315 |
| VS Code / Cursor | `pnpm --filter @dac/vscode package` | `packages/vscode/dac-vscode-0.1.0.vsix` | 374249 |
| Figma | `pnpm --filter @dac/figma-plugin package` | `dist/dac-figma-plugin-0.0.0.zip` | 219003 |
| Zed | `pnpm package:zed` | `dist/dac-zed-0.0.1.tar.gz` | 11415 |

Assets are generated and ignored, not committed. npm pack used a temporary npm cache locally because the default cache is not writable in the sandbox (`npm_config_cache=/tmp/des58-npm-cache`). Normal build command is unchanged.

## Verification

- `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, full `pnpm test` pass. Final full checks used pinned Node **26.13.0** and pnpm **12.16.1** (the host's default Node was 26.12.0). Vitest: 929 tests across 56 files, plus tree-sitter corpus tests. Tests required execution outside the sandbox for tree-sitter and localhost sockets.
- `node scripts/smoke-release.mjs cli-v0.1.0` passes under Node 26.13.0: npm installation in a temporary prefix with engine-strict; all three npm executable links exist; actual installed `dac` runs `check examples/rasoi`, `fmt --check fixtures/listing/screens`, `export figma examples/rasoi`, and preview returns HTTP 200 plus a compiled project over SSE. Installed LSP answers initialize with `--stdio`; MCP lists tools.
- Other smoke commands pass: `node scripts/smoke-release.mjs vscode-v0.1.0`, `figma-plugin-v0.0.0`, `zed-v0.0.1`. VSIX contains bundled server/schemas; Figma manifest's main/UI exist; extracted Zed manifest version matches and pinned grammar revision/path exists in Git.
- Tested release script in disposable worktree/branch `codex/DES-58-release-test` for **all four** components using `9.8.7-des58test`: version sources, dated changelog extraction, exact commit title, annotated tag type. Temporary branch/worktree and all four tags deleted afterward. No tags remain from testing.
- `node scripts/release-info.mjs cli-v99.0.0` fails as expected on the version mismatch before changelog extraction. Successful release-info extraction tested for all four disposable releases.
- actionlint unavailable. Carefully reviewed workflow actions, expressions, inputs, permissions, destination handling and shell quoting; all three multiline shell blocks pass `bash -n`. Workflow publication has not been executed.
- Latest rebase after full tests changes only main's CI bootstrap; release bootstrap adjusted to match. Final smoke/static checks passed after implementation changes.

## Decisions / limits / open questions

- **Figma manifest deviation:** its supported schema has no version field, and the allowed files exclude its source manifest. Keep `package.json` authoritative; copy the manifest unchanged into zip. Validator checks a manifest version if one is ever present. No language/design decisions changed.
- CLI version starts at 0.1.0; other components retain their existing versions. Run the release script with a new version to prepare the first dated release section/tag; current initial assets are local verification builds.
- External release repository must already exist. GitHub creates a missing destination tag against its default branch; the annotated tag identifying source stays in the source repository. A public Zed asset still needs access to its pinned grammar repository if the source repository is private (documented).
- No real GitHub publication, Figma desktop import, Zed UI installation or Linux execution performed. Archives and CLI behavior were tested on macOS; tools use macOS/Linux-compatible zip/tar/Node APIs.
- Lead owns cross-review, `docs/handoff.md` update, Linear status and first authorized publication. No other agents started.

## Review

Pending Claude review.
