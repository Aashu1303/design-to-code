# DES-30: MCP server: write with validate-before-save

Linear: https://linear.app/design-to-code/issue/DES-30
Assignee: claude   Reviewer: codex
Branch: claude/DES-30   Worktree: ../design-to-code-claude-DES-30

## Goal
Let AI change the master design (edit screens, create screen variants for ideation) but never save anything that doesn't compile. Builds on the DES-29 read tools in packages/mcp.

## Read first
- AGENTS.md, docs/decisions/0002-no-logic.md, 0006
- packages/mcp/ (server.ts, project.ts real-path confinement, describe.ts, README) and .agents/handoff/DES-29.md
- packages/compiler/src/index.ts (`compile`, `format`), docs/errors.md

## Allowed files
- packages/mcp/**
- .agents/handoff/DES-30.md

Do not edit packages/compiler/** (DES-31 runs in parallel) or packages/cli/**.

## Acceptance criteria
- [ ] `update_screen` (path + full source; may create a new `.dac` file under `screens/` for a new screen or screen variant), `apply_edit` (path + exact old text + new text, must match exactly once), `delete_screen_file` is out of scope
- [ ] Every write compiles the whole project with the proposed text, formats it with `format()`, and saves only if there are zero errors; otherwise returns diagnostics (CLI `--json` shape) and leaves the file byte-for-byte unchanged (test)
- [ ] Writes are atomic (temp file + rename), stay inside the project's real path (reuse DES-29 confinement; symlink and traversal tests), only `.dac` under `screens/` or `ds/` (no token/mapping JSON writes in this ticket), and land on disk so `dac preview` and git see them
- [ ] Optional `expectedHash` (of the current file) so concurrent edits are rejected instead of overwritten
- [ ] The response returns the saved formatted source, its hash, and a one-line summary of which screens changed
- [ ] Demo test: starting from fixtures/listing (temp copy), add a HostCard under the attributes in ListingDetail via `apply_edit`; it compiles and is saved. An invalid edit (unknown component) is rejected with DAC004 and the file is unchanged
- [ ] README: write tools, safety rules, a sample prompt for creating a screen variant
- [ ] Package tests per step, full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` at the end

## When done
Commit after each step, write .agents/handoff/DES-30.md, report with `hc send`, and stop.
