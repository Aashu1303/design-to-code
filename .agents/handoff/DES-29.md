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
