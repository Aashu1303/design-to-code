# DES-29: MCP server: read tools

Linear: https://linear.app/design-to-code/issue/DES-29
Assignee: claude   Reviewer: codex
Branch: claude/DES-29   Worktree: ../design-to-code-claude-DES-29

## Goal
Give an AI model exactly the design context it needs, and nothing more, so it can ideate on and create variants of the master design. A local MCP server over a project folder, built on the compiler (never re-implements language rules).

## Read first
- AGENTS.md, docs/plan.md (AI goals: cheap context, AI-native), docs/decisions/0006 (native components; Figma is the visual)
- packages/compiler/src/index.ts (`compile`, `format`, symbols), src/ir/README.md, src/figma/README.md
- packages/cli/src/check.ts (project file collection; reuse its approach) and packages/cli/README.md (`--json` diagnostic shape)
- packages/lsp/src/workspace.ts (how another tool loads a project)
- MCP TypeScript SDK (`@modelcontextprotocol/sdk`): stdio server, tool definitions with Zod input schemas

## Allowed files
- packages/mcp/** (replace the placeholder; `dac-mcp` bin with the tsx shim pattern from packages/cli/bin/dac.mjs; README with Claude Code / Claude Desktop config)
- pnpm-lock.yaml (the MCP SDK; nothing else without a reason)
- tsconfig.json at the root only for the project reference
- .agents/handoff/DES-29.md

Do not edit packages/compiler/** (DES-31 runs in parallel) or packages/cli/**.

## Acceptance criteria
- [ ] Tools: `list_components` (name, native/composed, variants, one-line props summary), `get_component` (props with types/defaults, variants, slot, Figma mapping summary), `list_screens` (name, targets, states, variants), `get_screen` (formatted source + only the components it uses, compact), `list_tokens` (by category, light/dark values), `validate` (compile a proposed source for a file in the project context without writing; return diagnostics in the CLI `--json` shape)
- [ ] `get_history` stub is out of scope (needs DES-31/32); leave a clear seam
- [ ] `get_screen` for ListingDetail is under 3,000 tokens (measure with a simple chars/4 estimate in a test and print it)
- [ ] Recompiles on file changes (or per call, if fast enough; under 50 ms on the sample) and never throws; errors come back as tool errors with diagnostics
- [ ] Tests drive the server in-process through the SDK client (no network); README shows how to connect it to Claude Code and Claude Desktop
- [ ] Package tests per step; full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` at the end

## Out of scope
- Write tools (DES-30), history (DES-31/32), eval set (DES-35).

## When done
Commit after each step, write .agents/handoff/DES-29.md, report with `hc send`, and stop.
