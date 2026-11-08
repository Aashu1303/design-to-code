# @dac/lsp

Editor-independent language server for `.dac` files, speaking LSP over stdio. It reuses `@dac/compiler` (`parse`, `compile` and its symbol index, `format`) and never re-implements language rules.

## Run

```
pnpm exec dac-lsp --stdio
```

`packages/lsp/bin/dac-lsp.mjs` loads the TypeScript sources through tsx, like `dac`. Stdout carries the protocol; nothing else writes to it.

## Workspace

A project is a folder containing `ds/` and/or `screens/`. The server compiles every `.dac` and `.json` under those two folders together, as `dac check` does. A folder opened in the editor counts if it is such a folder; a file opened from deeper inside one finds its project by walking up. A `.dac` file outside any project is compiled alone. Open-document text always wins over what is on disk.

Initialization option: `{ "debounceMs": 75 }` sets the quiet period before diagnostics are recomputed after an edit.

## Features

| Feature            | Notes                                                                                                                                                            |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Diagnostics        | Code, severity, message and hint (also in `data.hint`). Debounced; one recompile of the sample project takes a few milliseconds.                                 |
| Go to definition   | Components, variants, screens (`go X`), ids and states, tokens, profiles in `targets`.                                                                           |
| References, rename | Same names. Rename refuses keywords, invalid names, names with no declaration and names already declared. Renaming an id updates the `state` group that uses it. |
| Semantic tokens    | From the lexer plus the symbol index, so half-typed files keep their highlighting.                                                                               |
| Formatting         | `format()` from the compiler; files with errors are left alone.                                                                                                  |
| Document symbols   | Screens, components, variants, states, profiles.                                                                                                                 |
| Quick fixes        | DAC001 (re-indent), DAC002 (tab), DAC015 (comma), and any hint of the form `Replace X with Y.` / `Rename X to Y.` where X is exactly the flagged text.           |

Half-typed files: the lexer, the recoverable parser and the symbol index all keep working on partial input, so highlighting, outline and go-to-definition cover the parts that parse.

## VS Code

DES-34 will ship a thin extension. Until then use any generic LSP client extension (for example "Generic LSP Client" or `vscode-glspc`) with:

```json
{
  "languageServerExample.servers": [
    {
      "name": "dac",
      "command": ["pnpm", "exec", "dac-lsp", "--stdio"],
      "filetypes": ["dac"]
    }
  ]
}
```

and associate the extension: `"files.associations": { "*.dac": "dac" }`. Settings keys differ per generic client; the command and file type are what matter.

## Neovim (0.11+)

```lua
vim.filetype.add({ extension = { dac = 'dac' } })

vim.lsp.config('dac', {
  cmd = { 'pnpm', 'exec', 'dac-lsp', '--stdio' },
  filetypes = { 'dac' },
  root_markers = { 'ds', 'screens' },
})
vim.lsp.enable('dac')
```

Run from the repository root, or replace `pnpm exec dac-lsp` with the absolute path of `packages/lsp/bin/dac-lsp.mjs`. Semantic token highlights appear under `@lsp.type.class`, `@lsp.type.enumMember`, `@lsp.type.parameter` and so on.

## Tests

`pnpm --filter @dac/lsp test` drives the server through the protocol in-process (`src/test-client.ts`): two streams, one JSON-RPC connection each side, no editor.
