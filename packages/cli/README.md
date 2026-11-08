# @dac/cli

The `dac` command. Run from the repo root with `pnpm exec dac <command>`.

## `dac fmt [--check] <paths|globs>...`

Formats `.dac` files in place. `--check` lists unformatted files and exits 1.

## `dac check [--json] [path]`

Compiles a project and reports every diagnostic. `path` defaults to `.`.

Files: `.dac` sources and DTCG `.json` token files under `ds/` and `screens/`. If neither folder exists, all `.dac`/`.json` files under `path` (skipping `node_modules` and `.git`).

Text output, paths relative to the cwd (the format in `docs/errors.md`):

```text
screens/A.dac:4:3: error DAC004: Missing is not a component in this design system or your files.
  4 |   Missing
    |   ^~~~~~~
  Hint: Use a declared component or declare this component.
1 error, 0 warnings in 2 files.
```

Exit codes: `0` no errors (warnings allowed), `1` errors, `2` usage error (bad option, more than one path, path is not a directory, unexpected failure).

### `--json` contract

Consumed by the language server (DES-42) and MCP. Stdout is exactly one JSON line and nothing else:

```ts
{
  diagnostics: {
    file: string; // relative to the cwd, '/' separators
    range: {
      file: string;
      start: Position;
      end: Position;
    } // end exclusive
    code: string; // 'DAC004'
    severity: 'error' | 'warning';
    message: string;
    hint: string;
  }
  [];
  summary: {
    errors: number;
    warnings: number;
    files: number;
  }
}
// Position = { line: number; column: number; offset: number }
```

`line`/`column` are 1-based; `column` and `offset` count UTF-16 units. (The text output's `line:column` counts code points.) The frame is text-only and not part of the JSON; derive it from `range` and the source.

## `dac preview [--port n] [path]`

Starts the live preview for a project folder (same file collection as `dac check`) and prints the URL. It watches `ds/` and `screens/`, recompiles on save and pushes the IR over Vite's websocket. Compile errors show as an overlay while the last good render stays. Screen, state, profile and theme live in the URL hash, so they survive recompiles and reloads.

## `dac export figma [path] [-o file]`

Compiles with the same file collection as `dac check`, then writes a validated Figma plugin bundle containing IR, all profiles, resolved tokens and DS mapping keys. The path defaults to `.`; output defaults to `figma.bundle.json` (`--output` also works). Compiler errors print diagnostics to stderr, exit 1 and leave any existing output untouched; usage, missing native mappings and filesystem failures exit 2. Warnings permit export.

```sh
pnpm exec dac export figma fixtures/listing -o listing.bundle.json
```

Load the file in the [Figma plugin](../figma-plugin/README.md), select screens and build auto layout frames. Native component visuals are placeholders until DES-38.
