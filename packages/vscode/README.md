# Design-as-Code for VS Code and Cursor

## What's new in 0.1.0

Version 0.1.0 bundles the language server, so diagnostics, hover, completion,
navigation, formatting, and quick fixes work in repositories containing only
`.dac` files. The client uses `dac.serverPath` when set, the checkout's
`packages/lsp/bin/dac-lsp.mjs` during development, and the bundled server
otherwise. `dac.debounceMs` controls diagnostic debounce (75 ms by default).

JSON validation and completion are contributed for `ds/figma.json`,
`ds/enums.json`, and `ds/assets.json`.

Build `packages/vscode/dac-vscode-0.1.0.vsix` with `pnpm --filter @dac/vscode package`, then install the `.vsix` from **Extensions: Install from VSIX...**. Cursor uses the same VS Code extension format; from its terminal run `cursor --install-extension packages/vscode/dac-vscode-0.1.0.vsix`.

For development, run `pnpm install`, open the `packages/vscode` folder in VS Code or Cursor and press **F5** (`.vscode/launch.json` builds the bundle first and starts an Extension Development Host). Package a release with:

```sh
pnpm --filter @dac/vscode package
```

The package contains `dist/server.js` and generated schemas under
`dist/schemas/`.
