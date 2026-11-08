# Design-as-Code CLI

Install with Node 26.13.x: `npm i -g ./dac-cli-<version>.tgz`.
Includes `dac`, `dac-lsp --stdio`, and `dac-mcp [project]` with no runtime dependencies.

Run `dac check [project]`, `dac fmt --check <paths>`, `dac export figma [project]`, or `dac preview [project]`.
Preview serves the bundled app on localhost, recompiles saved design files, and exposes project history when Git is available.
