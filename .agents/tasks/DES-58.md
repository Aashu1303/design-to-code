# DES-58: Separate GitHub releases for every public distributable

Assignee: codex   Reviewer: claude
Branch: codex/DES-58   Worktree: ../design-to-code-codex-DES-58

## Goal
The human wants each thing we distribute to have its own versioned GitHub release, so every new version is easy to find and download. One release stream per component, tagged `<component>-v<semver>`:

| Component | Tag | Release asset(s) | How users install |
| --- | --- | --- | --- |
| VS Code / Cursor extension | `vscode-v0.1.0` | `dac-vscode-<v>.vsix` | Extensions → Install from VSIX |
| Figma plugin | `figma-plugin-v<v>` | `dac-figma-plugin-<v>.zip` (manifest + built plugin files) | Figma desktop → Import plugin from manifest |
| Zed extension | `zed-v<v>` | `dac-zed-<v>.tar.gz` (packages/zed + README; grammar fetched by its pinned rev) | Install Dev Extension |
| CLI + language server + MCP server | `cli-v<v>` | `dac-cli-<v>.tgz`, one self-contained npm package | `npm i -g ./dac-cli-<v>.tgz` gives `dac`, `dac-lsp`, `dac-mcp` |

## Build
1. **CLI package** (new `packages/dist-cli/` or a build in `packages/cli`): esbuild-bundle `dac`, `dac-lsp` and `dac-mcp` with `@dac/compiler`, `@dac/history`, `@dac/figma-plugin` (export parts) and `@dac/lsp`, so there are no workspace or `tsx` dependencies at runtime; include the built preview app (`apps/preview` production build) so `dac preview` works from the installed package. Keep `vite` as a real dependency only if `dac preview` truly needs it at runtime; prefer serving the prebuilt app. Its own `package.json` (name `dac-cli`, version, bin, engines from `.nvmrc`), README and LICENSE. `npm pack` produces the tgz.
2. **Figma plugin zip**: a `package` script in `packages/figma-plugin` that builds and zips `dist/plugin` (manifest.json pointing at relative files).
3. **Zed tarball**: a script that tars `packages/zed` (without `target/`).
4. **Version sources**: `packages/vscode/package.json`, `packages/figma-plugin` (manifest + package.json), `packages/zed/extension.toml` + `Cargo.toml`, the CLI package.json. Each component gets a `CHANGELOG.md` with an `## Unreleased` section (vscode already has one).
5. **Release script** `scripts/release.mjs <component> <version>` (root `pnpm release`): bumps that component's version files, moves `## Unreleased` into `## <version> - <date>`, commits `release(<component>): v<version>`, creates the annotated tag. It does not push; print the push command.
6. **Workflow** `.github/workflows/release.yml`: on tag push matching `*-v*` (and `workflow_dispatch` with a tag input). Reuse the runner picker from `ci.yml` (local self-hosted runner when online, else ubuntu-latest). Steps: parse component and version from the tag; fail if they don't match the component's version files; run `pnpm lint`, `typecheck`, `test`; build that component only; smoke test it (vsix contains `dist/server.js` and schemas; Figma zip contains a manifest whose files exist; CLI tgz installs into a temp prefix and `dac check examples/rasoi` exits 0 and `dac-lsp --stdio` answers initialize; Zed tarball contains extension.toml with a rev that exists in the repo); create the release with `gh release create <tag> <assets> --title "<Component> v<version>" --notes-file <changelog section>`. Do not mark component releases as the repo's "Latest" except the CLI.
7. **Publishing target**: releases go to the same repo by default. Support an optional repository variable `RELEASE_REPO` (e.g. a public `owner/dac-releases` repo) plus secret `RELEASE_TOKEN`, so the human can publish publicly while this repo stays private. Document both.
8. **Docs**: `docs/releasing.md` (how to cut each release, tag format, what the workflow checks, public repo option) and an "Install" section in the root README linking to each component's latest release (`https://github.com/<repo>/releases?q=<component>-v`).

## Allowed files
.github/workflows/release.yml (new), scripts/** , package.json (root scripts only), pnpm-lock.yaml, pnpm-workspace.yaml (only if a new package is added), packages/dist-cli/** (new) or packages/cli build files, packages/figma-plugin/{package.json,build.mjs,scripts/**,CHANGELOG.md}, packages/vscode/{CHANGELOG.md,package.json version only}, packages/zed/{CHANGELOG.md,scripts/**}, apps/preview build config only if needed, docs/releasing.md, README.md (Install section), .gitignore, .agents/handoff/DES-58.md. Do not change `.github/workflows/ci.yml` behaviour.

## Acceptance criteria
- [ ] Every component builds its asset locally with one command each; list sizes in the handoff
- [ ] CLI tgz installed in a temp prefix runs `dac check examples/rasoi`, `dac fmt --check`, `dac export figma`, `dac preview` (serves HTTP 200), `dac-lsp` initialize, `dac-mcp` lists tools
- [ ] `scripts/release.mjs` tested on a throwaway branch: bumps, changelog move, commit and tag created; then delete the tag and branch
- [ ] Workflow validated (`actionlint` if you can install it locally, else careful review) and the tag/version mismatch path tested by running its parse step as a script
- [ ] No release is actually created or tag pushed in this ticket (the lead does the first release with the human's go-ahead)
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit, write .agents/handoff/DES-58.md, report with `hc send t1 'DES-58 done: <one line>'`, and stop.
