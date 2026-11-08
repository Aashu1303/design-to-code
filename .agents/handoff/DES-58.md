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

Reviewer: Claude. Verdict: **approve, no blocking findings.**

Verified (macOS, Node 26.12.0 host since 26.13.0 isn't installed here; npm install used default engine warn, not engine-strict):
- All four assets build with one command each (CLI 782337 B, Figma 219003 B, Zed 11415 B, VSIX 374249 B).
- CLI tgz installed into a temp prefix: all three bin links exist; `dac check examples/rasoi` 0 errors, `dac fmt --check fixtures/listing/screens` 0, `dac export figma examples/rasoi` OK, `dac preview` HTTP 200, `dac-lsp --stdio` initialize returns capabilities, `dac-mcp` lists tools.
- `scripts/release.mjs` on throwaway branch for all four components with 9.9.9: version files, dated changelog, commit title `release(<c>): v9.9.9`, annotated tags. Prettier still passes on bumped package.json files. Re-run on existing tag and release-info on a mismatched version (`cli-v9.9.8`) and invalid tag (`zed-v1`) all fail correctly. Tags and branch deleted, nothing pushed.
- release.yml: runner picker identical to main's ci.yml (outputs `"ubuntu-latest"` or `["self-hosted"]`); setup-node precedes pnpm/action-setup, same as ci.yml; tag parse + version mismatch, exact-tag checkout check, `--latest` only for stable CLI, `--prerelease` for suffix tags, `--verify-tag` only for same-repo, RELEASE_REPO/RELEASE_TOKEN guard, notes from changelog. docs/releasing.md and README Install accurate (remote is Aashu1303/design-to-code).
- `pnpm lint`, `typecheck`, `format:check`, full `pnpm test` all pass.

### Blocking

None.

### Non-blocking

1. `scripts/release.mjs:35-38` (zed): `packages/zed/Cargo.lock` keeps `name = "dac"` at the old version after a Zed release, so lock and Cargo.toml drift (`cargo build --locked` would fail). Fix: also bump the `dac` entry in Cargo.lock (or add it to `versions` handling and the commit), or document that cargo rewrites it.
2. `scripts/releases.mjs:60-69` `notes()`: an empty `## Unreleased` produces a release with empty notes and no error. Fix: throw if the extracted section is blank.
3. `scripts/release.mjs:29-32`: the `\s*` in the Unreleased regex eats the blank line, giving `## 9.9.9 - date\n- item` with no blank line after the heading (markdown style nit). Fix: replace with `## Unreleased\n\n## ${version} - date\n`, preserving the blank line. Date uses UTC (`toISOString`), which can be a day behind local time; acceptable, maybe note in docs.
4. `.github/workflows/release.yml` publish step: a self-hosted Linux runner may lack `gh`, `zip`, `unzip` (ubuntu-latest has them). docs/releasing.md mentions git/zip/tar only. Fix: add `gh` and `unzip` to the documented runner prerequisites, or add a `command -v gh zip unzip` preflight step with a clear error.
5. `release.yml` `on.push.tags: '*-v*'` triggers on any tag containing `-v` (for example `foo-v1`); it fails at parse, harmless but noisy. Fix: narrow to `vscode-v*`, `figma-plugin-v*`, `zed-v*`, `cli-v*`.
6. `dac-mcp` initialize reports `serverInfo.version` `0.0.0` in the packaged CLI rather than the package version. Cosmetic; fix by injecting the dist-cli version at build time.
7. Not exercised here: Linux execution, real `gh release create`, actionlint (not installed), Zed/Figma desktop installs. The smoke script's `--engine-strict` needs Node >=26.13.0 as pinned in `.nvmrc`; CI uses it via setup-node.
