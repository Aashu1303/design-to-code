# DES-40: Export fidelity report

Linear: https://linear.app/design-to-code/issue/DES-40
Assignee: codex   Reviewer: claude
Branch: codex/DES-40   Worktree: ../design-to-code-codex-DES-40

## Goal
After each export, show how faithful it is: elements exported, the share that are real library instances (PRD target ≥ 90%), and every unmapped element with its source file and line. Both in the Figma plugin (actual result) and in `dac export figma` (forecast from the mapping, before Figma).

## Read first
- AGENTS.md, docs/decisions/0006, docs/notion PRD metric (≥ 90% library instances)
- packages/figma-plugin/ (frames.ts / flow.ts run reports: instances, placeholders, fallbacks with file:line; main.ts result message; ui.ts) and handoffs DES-38, DES-39, DES-44
- packages/cli/src/export.ts (bundle export), packages/compiler/src/figma/ (mapping)

## Allowed files
- packages/figma-plugin/**
- packages/cli/src/export.ts and its tests, packages/cli/README.md
- .agents/handoff/DES-40.md

Do not edit packages/lsp/** (DES-42 phase 2 runs in parallel) or packages/compiler/**.

## Acceptance criteria
- [ ] One shared report shape (pure function, unit-tested): elements exported (native + composed + primitives counted separately), library instances, placeholders (unmapped / fallback reasons), share = instances / (instances + placeholders) for components, per-screen breakdown, list of unmapped elements with element id, component, reason, file:line
- [ ] Plugin UI shows the report after Export and Export flow: headline percentage with pass/fail against 90%, per-screen table, and the unmapped list; each entry copies `file:line` (no editor link in Figma) and the report can be copied as Markdown
- [ ] `dac export figma` prints a forecast from the mapping (components with a key and mapped variants/props vs missing), same shape, `--json` for tools; it never claims the real result (label it "forecast")
- [ ] Numbers match a manual count on the listing flow (document the manual count in the handoff), both forecast and plugin (fake API) report
- [ ] Package tests per step; full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` at the end

## When done
Commit after each step, write .agents/handoff/DES-40.md, report with `hc send`, and stop.
