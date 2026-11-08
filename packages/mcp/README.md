# @dac/mcp

Local MCP server (stdio) over a Design-as-Code project folder. It gives a model the design context it needs and nothing more. Everything comes from `@dac/compiler`; no language rules live here.

The project is the same file set as `dac check` (`ds/` and `screens/`, else every `.dac`/`.json`). Each call re-reads the folder and recompiles (about 3 ms on the sample; identical sources reuse the last result), so edits show up on the next call.

## Tools (read only)

| Tool                                | Returns                                                                                       |
| ----------------------------------- | --------------------------------------------------------------------------------------------- |
| `list_components`                   | name, `native`/`composed`, variants, one-line props summary                                   |
| `get_component { name }`            | props with types and defaults, variants, slot, Figma mapping summary                          |
| `list_screens`                      | name, targets, states, variants                                                               |
| `get_screen { name }`               | the screen's own declaration as formatted source, plus one line per component it uses (~450 tokens sample) |
| `list_tokens { category? }`         | tokens by category; `{ light, dark }` only where they differ                                  |
| `validate { file, source }`         | compiles `source` as `file` (project-relative `.dac` or `.json` path, new or existing) without writing; diagnostics as in `dac check --json` |

If the project does not compile, the read tools return a tool error whose text is `{ error, diagnostics, summary }`. `validate` returns `{ diagnostics, summary }` for any proposal it could compile (diagnostics may contain errors); a rejected path (not a `.dac`/`.json` file inside the project, including via symlinks) or a filesystem failure is a tool error with `{ error }`. Files and `ds/`/`screens/` folders whose real path is outside the project root are ignored. The server never throws.

`get_history` (DES-31/32) is not registered yet; add it at the marked seam in `src/server.ts`.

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
