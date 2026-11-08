# DES-54 handoff

## What changed

- Bundled `packages/lsp/src/bin.ts` and its compiler dependencies into
  `dist/server.js`; server resolution is configured path, workspace source
  server, then bundled server.
- Added JSON validation contributions and generated `figma`, `enums`, and
  `assets` schemas under `dist/schemas`.
- Extended grammar coverage for screen variants, profiles, native parts, and
  part actions.
- Versioned the extension at 0.1.0, updated the README, and added a changelog.

## Verification

- `pnpm --filter @dac/vscode test` (11 tests passed)
- `pnpm --filter @dac/vscode typecheck`
- Bundled server initialize smoke test returned LSP capabilities.
- `pnpm --filter @dac/vscode package`

VSIX: `packages/vscode/dac-vscode-0.1.0.vsix`, 2,363,398 bytes, 12 files:

```text
extension.vsixmanifest
[Content_Types].xml
extension/changelog.md
extension/readme.md
extension/language-configuration.json
extension/package.json
extension/dist/extension.js
extension/dist/server.js
extension/syntaxes/dac.tmLanguage.json
extension/dist/schemas/assets.schema.json
extension/dist/schemas/enums.schema.json
extension/dist/schemas/figma.schema.json
```

## Review

Pending cross-review by Claude.
