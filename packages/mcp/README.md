# @dac/mcp

Local MCP server (stdio) over a Design-as-Code project folder. It gives a model the design context it needs and nothing more. Everything comes from `@dac/compiler`; no language rules live here.

The project is the same file set as `dac check` (`ds/` and `screens/`, else every `.dac`/`.json`). Each call re-reads the folder and recompiles (about 3 ms on the sample; identical sources reuse the last result), so edits show up on the next call.

## Read tools

| Tool                        | Returns                                                                                                                                      |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_components`           | name, `native`/`composed`, variants, one-line props summary                                                                                  |
| `get_component { name }`    | props with types and defaults, variants, slot, Figma mapping summary                                                                         |
| `list_screens`              | name, targets, states, variants                                                                                                              |
| `get_screen { name }`       | the screen's own declaration as formatted source, plus one line per component it uses (~450 tokens sample)                                   |
| `list_tokens { category? }` | tokens by category; `{ light, dark }` only where they differ                                                                                 |
| `validate { file, source }` | compiles `source` as `file` (project-relative `.dac` or `.json` path, new or existing) without writing; diagnostics as in `dac check --json` |

If the project does not compile, the read tools return a tool error whose text is `{ error, diagnostics, summary }`. `validate` returns `{ diagnostics, summary }` for any proposal it could compile (diagnostics may contain errors); a rejected path (not a `.dac`/`.json` file inside the project, including via symlinks) or a filesystem failure is a tool error with `{ error }`. Files and `ds/`/`screens/` folders whose real path is outside the project root are ignored. The server never throws.

## Write tools

| Tool                                                   | Does                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `update_screen { file, source, expectedHash? }`        | replaces a whole `.dac` file, or creates one (a new screen or a screen variant)                  |
| `apply_edit { file, oldText, newText, expectedHash? }` | replaces `oldText` in an existing file; `oldText` must match exactly once (indentation included) |

Both return `{ file, source, hash, summary }`: the saved formatted source, its sha256, and a line such as `Saved screens/ListingDetail.dac: changed ListingDetail.` Pass the last `hash` back as `expectedHash` to reject the write if the file changed meanwhile.

Safety rules:

- The whole project is compiled with the proposed text, formatted with the compiler's `format()`, and saved only with zero errors. Otherwise the tool returns an error with `{ error, diagnostics: { diagnostics, summary } }` (the `dac check --json` shape) and the file is left byte for byte unchanged.
- Only `.dac` files under `screens/` or `ds/`. No token or mapping JSON, no deletes.
- Paths must stay inside the project's real path. Traversal, absolute paths, and any symlink in the path (a linked folder, in or out of the project, or a linked file) are rejected, since the compiler's file walk ignores them.
- Writes go to a temp file in the same folder, then rename (`.<name>.dac-tmp-<uuid>`), so readers never see a partial file. Temp files left by a killed server are removed on the next write in that folder once older than a minute. Saved files are on disk, so `dac preview` and git see them.

Sample prompt, creating a screen variant:

> Using the dac tools, read `ListingDetail` with `get_screen`. Create a variant as a new file `screens/ListingDetail.review.dac` that starts with `use acme-ds@3.2` and declares `screen ListingDetail.review extends ListingDetail`, where the host card sits above the attributes and the primary button says "Message host". Use only components from `list_components`. If the write returns diagnostics, fix them and retry.

### History

`get_history(screen, limit?)` returns the commits (newest first, default 10, at most 50) whose semantic diff touched `screen`: short hash, date, author, subject and up to three summary lines such as `added HostCard in Stack`. A design-system change that alters the screen counts. Commits that don't compile are listed with `compiles: false` instead of a diff. History is read with plain git from the object store (no checkout, no writes); the project may be a subfolder of the repository. Outside git the tool returns an error saying so. The same data as `dac log`.

## Connect

Claude Code, from the repo root:

```sh
claude mcp add dac -- pnpm --dir /path/to/design-to-code exec dac-mcp /path/to/your/project
```

Claude Desktop, `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "dac": {
      "command": "node",
      "args": [
        "/path/to/design-to-code/packages/mcp/bin/dac-mcp.mjs",
        "/path/to/your/project"
      ]
    }
  }
}
```

The project path defaults to the current directory.
