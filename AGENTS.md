# AGENTS.md

Shared instructions for every agent on this repo (Claude Code, Codex, anyone else). Read this file, then `docs/handoff.md`, before doing anything.

## What we're building

Design-as-Code (`dac`, placeholder name): a small, readable design language that is the source of truth for product design. Designers and AI write screens using only the team's design system. The compiler turns `.dac` files into a JSON IR that feeds a live preview, Figma export, a semantic diff and an MCP server for AI.

- Full plan: `docs/plan.md`
- Why things are the way they are: `docs/context.md` and `docs/decisions/`
- Current state and next work: `docs/handoff.md`
- Tasks: Linear project "Design-as-Code MVP" (team key `DES`), https://linear.app/design-to-code/project/design-as-code-mvp-07aa4e344260

## Non-negotiable rules

1. **No logic in the language, ever.** No loops, conditionals, variables, expressions or data binding. Interactions only move between screens and states (`go`, `back`, `state`, `as sheet|modal`). See `docs/decisions/0002-no-logic.md`.
2. **Nothing outside the design system compiles.** Every element is a DS component or a layout primitive (`Stack`, `Row`, `List`, `Space`).
3. **Named properties only**, 2-space indentation, properties before children. See `docs/plan.md` section 6.
4. **The IR is the contract.** Preview, diff, MCP and Figma export read the IR, never the source text.
5. **Don't change a decision silently.** To change anything in `docs/decisions/`, open an RFC (below) and get it resolved first.

## Stack and conventions

- TypeScript (strict) everywhere, pnpm workspaces, Vitest, ESLint + Prettier.
- Layout once DES-10 lands: `packages/compiler`, `packages/cli`, `packages/mcp`, `packages/figma-plugin`, `packages/lsp`, `packages/vscode`, `apps/preview`, `fixtures/`.
- Hand-written lexer + recursive-descent parser. No parser generators.
- Compact code, no comments unless the why is non-obvious.
- Tests next to the code (`*.test.ts`). Every compiler error code has a failing fixture.

## Commands

Use the Node version in `.nvmrc` and the pnpm version pinned in `package.json`:

```
pnpm install
pnpm test
pnpm lint
pnpm format:check
pnpm format
pnpm typecheck
```

## How the team works

We run several agents at once in the Herdr desktop app; the lead drives them with the `hc` CLI. Agents can't share memory, so **everything that matters lives in files**. If it's not written down, the other agent doesn't know it.

### Roles

- **Lead** (Claude Code, the first Herdr terminal): reads Linear, writes task briefs, assigns work, reviews handoffs, resolves RFCs, keeps `docs/handoff.md` current. Only the lead merges to `main`.
- **Workers** (Codex, extra Claude Code panes): take one brief at a time, in their own git worktree and branch.
- **Human** (Aashutosh): approves direction changes, breaks RFC ties, runs the readability sessions (DES-8).

### The loop

1. **Brief.** Lead writes `.agents/tasks/DES-<n>.md` from the template in `.agents/README.md`: goal, files the worker may touch, acceptance criteria, relevant decisions.
2. **Work.** Worker runs in its own worktree: `git worktree add ../design-to-code-<agent>-DES-<n> -b <agent>/DES-<n>`. It touches only the files its brief allows.
3. **Handoff.** Worker writes `.agents/handoff/DES-<n>.md`: what changed, decisions made, open questions, how to verify. Then it stops.
4. **Cross-review.** The other model reviews the branch (Claude reviews Codex's work and vice versa). Findings go in the handoff file under `## Review`.
5. **Merge.** Lead merges, updates `docs/handoff.md`, posts a one-paragraph summary on the Linear ticket, moves it to Done.

### Disagreements

- Open `.agents/rfc/NNNN-<topic>.md` with the question and options.
- Each model adds a `## Position (<agent>)` section with its recommendation and why.
- One round each. If they agree, the lead records the outcome in `docs/decisions/`. If not, the lead summarises both and asks the human.

### Parallel work

Only run tickets in parallel when their allowed files don't overlap and Linear shows no blocker between them. Never let two agents edit the same file at the same time.

## Definition of done (any ticket)

- Acceptance criteria in the Linear ticket are all checked.
- `pnpm test`, `pnpm lint`, `pnpm typecheck` pass (once they exist).
- Handoff file written, cross-review done, `docs/handoff.md` updated.
