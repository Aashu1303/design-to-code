# Design-as-Code for VS Code and Cursor

Build `packages/vscode/dac-vscode-0.0.0.vsix` with `pnpm --filter @dac/vscode package`, then install the `.vsix` from **Extensions: Install from VSIX...**. Cursor uses the same VS Code extension format; from its terminal run `cursor --install-extension packages/vscode/dac-vscode-0.0.0.vsix`.

The extension connects `.dac` files to `dac-lsp`. In a checkout of this repository it automatically uses `packages/lsp/bin/dac-lsp.mjs`; `dac-lsp` is not currently published, so outside this repository use a linked/global package bin or set `dac.serverPath` to a server path. `dac.debounceMs` controls diagnostic debounce (75 ms by default). Diagnostics, navigation, rename, semantic highlighting, outline, formatting, and quick fixes are supplied by the server.

For development, run `pnpm install`, open the `packages/vscode` folder in VS Code or Cursor and press **F5** (`.vscode/launch.json` builds the bundle first and starts an Extension Development Host). Package a release with:

```sh
pnpm --filter @dac/vscode package
```
