# DES-10: Set up TypeScript monorepo and CI

Linear: https://linear.app/design-to-code/issue/DES-10
Assignee: codex   Reviewer: claude
Branch: codex/DES-10   Worktree: ../design-to-code-codex-DES-10

## Goal
An empty but working monorepo that every later ticket builds on.

## Read first
- AGENTS.md
- docs/decisions/0004-stack.md

## Allowed files
- package.json, pnpm-workspace.yaml, tsconfig.base.json, tsconfig.json, eslint.config.js, .prettierrc, .editorconfig, .nvmrc, .gitignore
- packages/{compiler,cli,mcp,figma-plugin,vscode}/{package.json,tsconfig.json,src/index.ts,src/index.test.ts}
- apps/preview/{package.json,tsconfig.json,src/index.ts}
- fixtures/.gitkeep
- .github/workflows/ci.yml
- AGENTS.md: only the "Commands" section

## Acceptance criteria
- [ ] pnpm workspaces with the 5 packages and `apps/preview` as stubs (each exports a placeholder and has one passing test)
- [ ] TypeScript strict, shared base config, project references or equivalent
- [ ] ESLint + Prettier configured; `pnpm lint` and `pnpm format:check` pass
- [ ] Vitest; `pnpm test` runs across all packages
- [ ] `pnpm typecheck` passes
- [ ] GitHub Actions: install, lint, typecheck, test on push and PR
- [ ] "Commands" in AGENTS.md updated to the real commands
- [ ] Node version pinned (.nvmrc) to a current LTS

## Out of scope
- Any compiler logic, React/Vite setup beyond a stub, Figma plugin manifest.

## When done
Write .agents/handoff/DES-10.md and stop.
