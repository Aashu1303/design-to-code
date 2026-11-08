# DES-32: `dac diff` and `dac log` over git, plus MCP `get_history`

Linear: https://linear.app/design-to-code/issue/DES-32
Assignee: claude   Reviewer: codex
Branch: claude/DES-32   Worktree: ../design-to-code-claude-DES-32

## Goal
Turn git history into design history. `dac diff` compiles two revisions of a project and prints the semantic diff (DES-31); `dac log <screen>` lists the commits that changed a screen with one-line design summaries; the MCP server gets `get_history` so AI can see recent changes.

## Read first
- AGENTS.md, packages/compiler/src/diff/ (README/JSON contract v1, `diffProjects`, `formatDiffText`) and .agents/handoff/DES-31.md (follow-ups)
- packages/cli/src/ (commands map, check.ts file collection, README `--json` conventions)
- packages/mcp/ (server.ts tools, project.ts confinement, README)

## Allowed files
- packages/cli/** (`diff`, `log` commands)
- packages/mcp/** (`get_history` tool)
- packages/compiler/src/diff/** (only the DES-31 follow-up: DS component changes say what changed, e.g. "Button: default label "Next" → "Continue"", "Button: variant added ghost", instead of "component changed Button"; keep JSON contract compatible or bump to v2 with a note)
- .agents/handoff/DES-32.md

Do not edit packages/figma-plugin/** (DES-38 runs in parallel).

## Acceptance criteria
- [ ] Revisions are read with plain git (`git show <rev>:<path>` / `git ls-tree`), no checkout of the working tree, no custom VCS; works on any git repo where the project is a subfolder
- [ ] `dac diff [path]` (working tree vs HEAD), `dac diff <a> <b> [path]`, `--json` (contract from DES-31 plus revision info); exit 0 with or without changes, 1 if either side doesn't compile (print which side and its diagnostics), 2 on usage/git errors
- [ ] `dac log <Screen> [path] [-n N]`: commits that changed that screen (by semantic diff, not just file touches: a DS change that alters the screen counts), each with short hash, date, author, subject and 1-3 summary lines; skips commits where the screen didn't change
- [ ] MCP `get_history` (screen, limit): same data as `dac log`, compact for AI; confined to the project; clear message when the project is not in git
- [ ] DS component change wording (see allowed files)
- [ ] Tests with temporary git repos built in the test (init, commits of fixture edits): add HostCard, change a variant, add a state, add navigation, reorder; renamed files; first commit (no parent); a broken revision
- [ ] Performance: `dac log ListingDetail` over 50 commits under 3 s (cache compiled revisions by tree hash)
- [ ] Package tests per step; full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` at the end

## When done
Commit after each step, write .agents/handoff/DES-32.md, report with `hc send`, and stop.
