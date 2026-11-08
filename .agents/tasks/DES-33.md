# DES-33: Visual before/after diff in the preview

Linear: https://linear.app/design-to-code/issue/DES-33
Assignee: copilot   Reviewer: claude
Branch: copilot/DES-33   Worktree: ../design-to-code-copilot-DES-33

## Goal
In the browser preview, compare two revisions of a screen side by side with added, removed and changed elements highlighted, and browse a screen's history.

## Read first
- AGENTS.md (rule 4: preview reads IR only)
- packages/compiler/src/diff/ (README, JSON contract v1 with element ids), packages/history/ (revisions, log), packages/cli/src/live.ts and preview.ts (how the dev server pushes IR)
- apps/preview/ (App.tsx, Render.tsx, selection.ts URL hash)

## Allowed files
- apps/preview/**
- packages/cli/src/live.ts, packages/cli/src/preview.ts and their tests (serve history/diff data to the browser)
- .agents/handoff/DES-33.md

Do not edit packages/compiler/**, packages/figma-plugin/**, packages/mcp/**.

## Acceptance criteria
- [ ] The preview server exposes the git history for the project (via @dac/history): commits that changed each screen, and the compiled IR of any revision, plus the diff between two revisions (diffProjects JSON)
- [ ] History panel per screen: commits with date, author, subject and summary lines; picking one opens a before/after view
- [ ] Before/after: two device frames side by side (same profile, theme, state); elements highlighted by element id from the diff: added (green), removed (red, on the before side), changed (amber), moved (blue); a legend; a list of the text changes that scroll to the element when clicked
- [ ] Working tree vs HEAD is the default comparison when there are uncommitted changes
- [ ] Not a git repo → history panel hidden with a short note; never crashes
- [ ] Tests: highlight mapping from diff records to elements, history panel, before/after selection in the URL hash, server endpoints with a temporary git repo
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit after each step, write .agents/handoff/DES-33.md, report with `hc send`, and stop.
