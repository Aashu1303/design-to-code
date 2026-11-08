# Design-as-Code for VS Code and Cursor

Install the `.vsix` from **Extensions: Install from VSIX...**. Cursor uses the same VS Code extension format and installation command.

The extension connects `.dac` files to `dac-lsp`. In a checkout of this repository it automatically uses `packages/lsp/bin/dac-lsp.mjs`; otherwise install `dac-lsp` on `PATH`, or set `dac.serverPath` to an executable path. `dac.debounceMs` controls diagnostic debounce (75 ms by default). Diagnostics, navigation, rename, semantic highlighting, outline, formatting, and quick fixes are supplied by the server.

For development, run `pnpm install`, open this repository in VS Code or Cursor, and press **F5** from the `packages/vscode` folder. Package a release with:

```sh
pnpm --filter @dac/vscode package
```
