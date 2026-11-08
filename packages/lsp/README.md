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

| Feature            | Notes                                                                                                                                                                                                                                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Diagnostics        | Code, severity, message and hint (also in `data.hint`). Debounced; one recompile of the sample project takes a few milliseconds.                                                                                                                                                                                                                                   |
| Go to definition   | Components, variants, screens (`go X`), ids and states, tokens, profiles in `targets`.                                                                                                                                                                                                                                                                             |
| References, rename | Same names. Rename refuses keywords, invalid names, names with no declaration and names already declared. Renaming an id updates the `state` group that uses it.                                                                                                                                                                                                   |
| Semantic tokens    | From the lexer plus the symbol index, so half-typed files keep their highlighting.                                                                                                                                                                                                                                                                                 |
| Formatting         | `format()` from the compiler; files with errors are left alone.                                                                                                                                                                                                                                                                                                    |
| Document symbols   | Screens, components, variants, states, profiles.                                                                                                                                                                                                                                                                                                                   |
| Hover              | Components (native/composed, props with types and defaults, variants, slot, Figma key mapped or not), layout primitives, variants (values), props (type, default, current value), tokens (canonical path, type, light and dark values, also in token JSON), screens in `go` (targets, states, variants), profiles (viewport, density, safe areas), states and ids. |
| Completion         | See below. Triggers: `.` ` ` `:` `[` `,`.                                                                                                                                                                                                                                                                                                                          |
| Colour swatches    | `documentColor` for colour token uses in `.dac` and colour token keys in token JSON; `colorPresentation` returns token names only, never raw colours.                                                                                                                                                                                                              |
| Quick fixes        | DAC001 (re-indent), DAC002 (tab), DAC015 (comma), and any hint of the form `Replace X with Y.` / `Rename X to Y.` where X is exactly the flagged text.                                                                                                                                                                                                             |

### Completion

Context comes from the cursor line plus the parent block (found by indentation, mapped to the partial AST), so it works while the file does not compile. Everything offered comes from the design system:

- element names: DS components and `Stack`/`Row`/`List`/`Space` (children only where the parent accepts them; properties before children);
- `Button.` : that component's variants; `go X.` : screen variants;
- property names: props declared on the component under the cursor, plus `width`/`height`/`id`/`on tap`/`on longpress`, minus those already set; in a `state` group, the props of the element with that id;
- values: tokens of the prop's category (`fill`/`hug` for sizing), enum values, `true`/`false`, component references of the declared type; inside `[...]` the item type;
- `go ` screens, `as ` sheet/modal, `state ` this screen's states (including the base screen's) and `default`, `targets: [` profiles including built-ins, `on ` triggers.

Nothing is offered inside strings or comments. Icons, images, text and numbers have no DS-declared names, so nothing is offered for them.

The design-system data comes from the IR of the full compile; if that has no IR (half-typed screen) the server compiles the `ds/` files alone, then without `figma.json` (a native component missing from the mapping fails the compile with DAC052), then falls back to the last good catalog.

Limits: enum values are not declared anywhere yet (DS format, phase 2), so the server offers the built-in ones (`Align`, `Justify`, `Scroll`, `Overflow`) and the values the DS itself uses in defaults and variants. Swatches cover sRGB colours (stored hex or sRGB components); other colour spaces without a hex get none. In `*.dark.json` files the swatch is the dark value (every other file shows the light value).

Client capabilities: hover is markdown only when the client lists `markdown` in `hover.contentFormat`, otherwise plaintext; completion kinds the client does not list (default: Text to Reference) fall back to older ones (`EnumMember`→`Value`, `Struct`→`Class`, `Event`→`Property`).

The language rules (primitive names, props and types, token resolution, enum values, component-reference and slot compatibility) come from the compiler's metadata exports (`packages/compiler/src/metadata`), the same code lowering uses.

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
