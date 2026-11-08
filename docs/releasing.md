# Component releases

Each public distributable has its own version, changelog and GitHub release stream:

| Component        | Tag                       | Local build                               | Asset                                       |
| ---------------- | ------------------------- | ----------------------------------------- | ------------------------------------------- |
| VS Code / Cursor | `vscode-v<version>`       | `pnpm --filter @dac/vscode package`       | `packages/vscode/dac-vscode-<version>.vsix` |
| Figma plugin     | `figma-plugin-v<version>` | `pnpm --filter @dac/figma-plugin package` | `dist/dac-figma-plugin-<version>.zip`       |
| Zed              | `zed-v<version>`          | `pnpm package:zed`                        | `dist/dac-zed-<version>.tar.gz`             |
| CLI, LSP, MCP    | `cli-v<version>`          | `pnpm --filter dac-cli package`           | `dist/dac-cli-<version>.tgz`                |

Use the Node version in `.nvmrc`, install with `pnpm install --frozen-lockfile`, and have Git, zip and tar available. CLI distributions contain the prebuilt preview and bundled servers; there are no runtime npm dependencies. Git is needed for history features.

Add release notes under the component's `CHANGELOG.md` Unreleased heading. From a clean branch run `pnpm release <component> <version>`. This updates only that component's version sources and changelog, commits, and creates an annotated tag. Versions use major.minor.patch with an optional prerelease suffix. The script prints the push command and never pushes. Review the commit and tag before running that command. For Zed, both extension.toml and Cargo.toml are updated. Figma's manifest schema does not support a version field, so package.json carries its version and the manifest is copied unchanged into the archive.

The release workflow runs on component tag pushes or manual dispatch with a tag. It checks out that exact tag, validates versions and dated release notes, runs lint, formatting, typecheck and tests, builds only the requested distribution, and smoke tests its contents. CLI smoke tests install into a temporary npm prefix and exercise compilation, formatting, export, preview, LSP and MCP. Zed's pinned grammar revision must exist in Git. Only CLI releases are marked Latest; prerelease tags create prereleases.

By default releases are created in this repository using `GITHUB_TOKEN` with contents:write. To publish assets in a separate public repository while keeping source private, set the repository variable `RELEASE_REPO` to `owner/dac-releases` and secret `RELEASE_TOKEN` to a token with contents:write on that destination. The destination must already exist. GitHub creates the component tag against the destination repository’s default branch when it does not already exist; the workflow never pushes source history to that repository. Keep private source details out of changelogs and shipped assets. Changing the destination does not change source checkout or validation.

Install the VSIX through Extensions → Install from VSIX. Unzip Figma's archive and import its manifest in Figma desktop. Extract Zed's archive and use Install Dev Extension on the `zed` directory (its grammar is fetched from the pinned repository revision). Install CLI with `npm i -g ./dac-cli-<version>.tgz`; this provides `dac`, `dac-lsp` and `dac-mcp`.

Zed fetches its pinned grammar from the source repository. A public asset alone does not make a private grammar accessible; Zed users need repository access until the grammar is published publicly.
