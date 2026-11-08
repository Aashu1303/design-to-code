# Security Policy

## Supported Versions

Design-as-Code (`dac`) is currently in active `0.x` development. Security fixes are applied to `main` and shipped in the latest component releases (`cli-v*`, `vscode-v*`, `figma-plugin-v*`, `zed-v*`).

| Version | Supported |
| :--- | :--- |
| `main` / latest `0.x` | Yes |
| Older tags | No |

## Security Boundaries in Design-as-Code

1. **No logic or code evaluation in `.dac` files:** The compiler (`@dac/compiler`) parses `.dac` and W3C Design Token `.json` files strictly as data and never executes user code.
2. **MCP Server (`@dac/mcp`):** Read and write tools are confined to the resolved real path of the target project root. Symlinks, path traversal (`..`), and writes outside `ds/*.dac` or `screens/*.dac` are rejected.
3. **Figma Plugin (`@dac/figma-plugin`):** Validates bundles against the IR schema on the main thread and makes no external network requests.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately through [GitHub Private Vulnerability Reporting](https://github.com/Aashu1303/design-to-code/security/advisories/new) on this repository. Include:

- Affected package (`@dac/compiler`, `@dac/mcp`, `@dac/cli`, `@dac/lsp`, `@dac/figma-plugin`, `@dac/preview`, etc.)
- Minimal reproduction steps or sample `.dac` / `.json` input
- Expected vs. actual behavior and potential impact
