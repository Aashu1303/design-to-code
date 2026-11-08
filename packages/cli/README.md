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

## `dac export figma [path] [-o file] [--json]`

Compiles with the same file collection as `dac check`, then writes a validated Figma plugin bundle containing IR, all profiles, resolved tokens and DS mapping keys. The path defaults to `.`; output defaults to `figma.bundle.json` (`--output` also works). Compiler errors print diagnostics to stderr, exit 1 and leave any existing output untouched; usage and filesystem failures exit 2. Warnings permit export.

```sh
pnpm exec dac export figma fixtures/listing -o listing.bundle.json
```

Load the file in the [Figma plugin](../figma-plugin/README.md), select screens and build auto layout frames. Native component visuals are placeholders until DES-38.

## `dac diff [<a> [<b>]] [--json] [path]`

Semantic design diff (the DES-31 engine) between compiled revisions of a project. Revisions are read with plain git (`git ls-tree` / `git cat-file`) from the object store; the working tree is never checked out or modified. The project folder may be a subfolder of the repository.

- `dac diff [path]`: HEAD vs the working tree (uncommitted and untracked files included).
- `dac diff <rev> [path]`: `<rev>` vs the working tree (a lone argument that is a directory is the path).
- `dac diff <a> <b> [path]`: two revisions. A revision where the project folder doesn't exist counts as an empty project.
- `--json`: the `formatDiffJson` v1 object plus `revisions: { before, after }` (full commit hashes; `after` is `null` for the working tree).

Exit 0 with or without changes (`No design changes.`), 1 if a side doesn't compile (stderr names the side, then its diagnostics), 2 on usage or git errors.

## `dac log <Screen> [path] [-n N] [--json]`

Commits (newest first, default 10) that changed a screen. Each commit's tree is compared with its first parent by semantic diff, so a design-system change that alters the screen counts and a rename or a docs-only commit does not. Output per commit: short hash, date, author, subject, then 1-3 summary lines (`+N more changes` when longer). The first commit diffs against an empty project. A commit that, or whose parent, doesn't compile is listed with `compiles: false` and no diff. Compiled revisions are cached by tree hash, so 50 commits take well under a second. `--json` prints `{ screen, entries }`.

After writing the bundle, export prints a **forecast** fidelity report. `--json`
prints one JSON object to stdout: the shared report (`mode`, `target`, `elements`,
`native`, `composed`, `primitives`, `instances`, `placeholders`, `share`, `passes`,
`screens`, `unmapped`) plus `output` (bundle filename). Diagnostics stay on stderr.
The bundle file itself is unchanged by `--json`.

The forecast includes every screen/variant, named state and selected target profile,
matching **Export whole flow**. Share is `instances / (instances + placeholders)`;
primitives are excluded, composed component frames count as placeholders. `share`
and `passes` are null when there are no components. The target is 0.9.
Missing key, variant or slot mappings predict placeholders (`kind: "blocking"`).
Props without Figma mappings retain library defaults and are listed separately as
**Property gaps** (`kind: "property-gap"`); they do not reduce instance share in
either forecast or actual reports. Runtime import, property-resolution and slot
failures become blocking reasons in actual reports.

Each `unmapped` entry includes `kind`, screen, profile, state, element id,
component, reason, file and line. JSON retains each occurrence. Text groups repeated
entries by `file:line` within the blocking and Property gaps sections, retaining
occurrence counts, reasons, element ids and screen/state/profile contexts.
Missing mappings permit bundle export and are reported. The forecast cannot verify
published keys, actual property names or editable slots; only the plugin reports
actual results. The listing mapping forecasts 138/138 instances (100%), with 42
property-gap occurrences grouped at seven source locations.

```sh
pnpm exec dac export figma fixtures/listing -o listing.bundle.json --json
```
