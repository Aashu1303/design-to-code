# DES-35: AI edit eval set

Linear: https://linear.app/design-to-code/issue/DES-35
Assignee: claude   Reviewer: codex
Branch: claude/DES-35   Worktree: ../design-to-code-claude-DES-35

## Goal
Measure how often an AI model succeeds at design edits through the MCP server alone, instead of eyeballing it (PRD target: at least 4 of 5 runs per task).

## Read first
- AGENTS.md, docs/plan.md (AI goals), packages/mcp/ (tools, README), packages/compiler/src/diff/ (semantic diff to check results)
- The Anthropic TypeScript SDK and the MCP client in @modelcontextprotocol/sdk

## Allowed files
- packages/evals/** (new workspace package `@dac/evals`)
- root tsconfig.json (project reference), pnpm-lock.yaml (`@anthropic-ai/sdk`)
- .agents/handoff/DES-35.md

Do not edit other packages (other agents run in parallel).

## Acceptance criteria
- [ ] 5 tasks on a temp copy of fixtures/listing: add a component (HostCard under the attributes), change a variant, add a state, add navigation, reorder a section; plus 1-2 variant-ideation tasks (create `screen ListingDetail.compact extends ListingDetail` with a described change)
- [ ] Each task: prompt, expected semantic changes (DES-31 diff records, matched loosely: kinds + targets), and a pass check (project compiles + expected changes present + no unexpected changes outside the target screen)
- [ ] Runner: `pnpm --filter @dac/evals eval [--runs 5] [--model <id>] [--task <name>]` starts dac-mcp on a fresh temp copy per run, gives the model only the MCP tools, lets it work (tool loop with a step limit), then diffs before/after; prints a pass rate per task and a summary table; writes results JSON
- [ ] Default model `claude-sonnet-5-5`; needs ANTHROPIC_API_KEY; without a key it exits with a clear message. Unit tests run with a scripted fake model (no network), including a pass and a fail case
- [ ] README: how to run, how to add a task; record a baseline only if a key is available (otherwise leave a placeholder and say so in the handoff)
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit after each step, write .agents/handoff/DES-35.md, report with `hc send`, and stop.
