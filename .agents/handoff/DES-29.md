# DES-29 handoff: MCP read tools

Branch `claude/DES-29`. Touched only `packages/mcp/**` and `pnpm-lock.yaml` (root tsconfig already referenced mcp).

## What changed
- `packages/mcp`: stdio MCP server (`@modelcontextprotocol/sdk` 1.32, Zod 4) with `list_components`, `get_component`, `list_screens`, `get_screen`, `list_tokens`, `validate`. `dac-mcp [projectDir]` bin via the tsx shim.
- `src/project.ts`: reads the same file set as `dac check` (paths relative to the project root); `Workspace` recompiles per call and memoises on identical sources. `with()` compiles a proposal overlay for `validate` without writing.
- `src/describe.ts`: pure IR to compact-output functions. `src/server.ts`: tool registration; every handler is try/catch, and a project with errors returns `isError` with `{ error, diagnostics, summary }`.
- `get_screen` returns the screen's file via `format()`, plus one line per used component (walks elements, states, component-ref values, composed templates and `extends`).
- `get_history` seam: comment in `src/server.ts`.
- README with Claude Code and Claude Desktop config.

## Measured
- `get_screen ListingDetail`: 1815 chars, about 454 tokens (chars/4), limit 3,000.
- `validate` on the sample: about 3 ms per call (limit 50 ms).

## Decisions / notes
- `validate` returns diagnostics as a normal result (even with errors); read tools return tool errors when the project does not compile.
- `validate` accepts only project-relative `.dac`/`.json` paths inside the root (rejects absolute and `..`).
- `get_screen` returns the whole source file; if several screens share a file, all appear. The sample has one per file.
- `list_tokens` returns a single value where light equals dark, else `{ light, dark }`. Colours use `hex` when present.
- Prop types print in source spelling (`Text`, `Icon`, `Ratio`).

## Open questions
- Should `get_screen` accept a state or variant and return only that part? Not asked for.
- File watching is not needed at current speed; revisit if projects get large.

## Verify
`pnpm test && pnpm lint && pnpm typecheck && pnpm format:check` (all pass); `pnpm --filter @dac/mcp exec vitest run src --reporter=verbose` prints the token and timing numbers.

## Review
(Codex fills in.)

### Codex cross-review (2026-11-08)

**Blocking B1 — symlinks escape the project boundary** (`packages/mcp/src/project.ts:11-26,31-34`). The path guard checks lexical containment, while file collection follows source-file symlinks and symlinked `ds`/`screens` roots. Reproduced over real stdio: symlink `screens/Leak.dac` to a valid DAC file outside the temporary project. `list_screens` lists its `OutsideProject` screen, `get_screen OutsideProject` returns external source, and `validate` accepts `screens/Leak.dac`. Check canonical containment before reads and validation, including existing ancestors of new paths. Cover external file and directory symlinks without breaking new in-root files. Ordinary `../`, nested traversal, absolute paths and sibling-prefix escapes were correctly rejected.

**Blocking B2 — unrelated screens leak into get_screen** (`packages/mcp/src/describe.ts:164-165`). The implementation formats the whole owning file. Appending a valid `screen Unrelated` using `Sheet` to ListingDetail.dac makes `get_screen ListingDetail` include the unrelated declaration and text, though its component summary correctly excludes Sheet. This violates the focused screen-context goal and can inflate responses arbitrarily. Select the declaration using compiler spans/AST and reuse compiler formatting, preserving necessary context without implementing parsing rules. Add a multi-screen-file regression test.

**Non-blocking N1 — validation documentation overstates the contract** (`packages/mcp/README.md`, Tools section). “validate always returns { diagnostics, summary }” is false for rejected paths and filesystem failures: those return a tool error with `{ error }`. Document both outcomes and mention `.dac`/`.json` extensions in the file schema description. Otherwise descriptions, examples, required fields and optional category schema are clear for an AI.

Verification: reviewed `git diff main...HEAD` against the brief and AGENTS.md. Compiler compile/format are reused, summaries consume IR, no language rules are duplicated, and the diff stays in allowed files. All four requested checks pass: `pnpm test` (444 tests), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`. Machine Node is v26.12.0 versus .nvmrc 26.13.0; pnpm is 12.16.1.

A disposable SDK client launched the real dac-mcp bin over stdio against a temp copy of fixtures/listing. Inspected all six tool schemas/descriptions and called every tool. ListingDetail is 1815 chars / about 454 tokens; its summary contains exactly AttributeRow, Button, EmptyState, HostCard, IconButton, ImagePager, NavBar and Text. Good/broken proposals returned CLI JSON diagnostic keys/ranges and summary; recursive before/after file-content snapshots confirmed no validation writes. Verified category filtering, unknown component/screen/category/tool, invalid input types, path traversal rejection, disk-edit visibility, broken-save tool errors and recovery. No tested request killed the server; subsequent requests succeeded and stderr stayed empty. The disposable script, temporary project and external target were deleted and the subprocess closed. No implementation files changed.

## Fixes

- **B1:** `readProject` drops files and `ds/`/`screens/` roots whose real path is outside the real project root (and dangling links). `projectPath` (validate) canonicalises the target, or its deepest existing ancestor for new paths, and rejects escapes. Tests: external file symlink, external directory symlink, `screens` root symlinked outside, in-root symlinked file still loads, new in-root file validates.
- **B2:** `get_screen` finds the screen block by its IR span in the compiler AST, slices that declaration and formats it with the compiler's `format`. Regression test appends an unrelated `Sheet` screen to ListingDetail.dac; it appears only under its own name.
- **N1:** README documents both `validate` outcomes, the `.dac`/`.json` path rule and the real-path rule.
- Checks: `pnpm test` (mcp 13 tests), `lint`, `typecheck`, `format:check` pass.
