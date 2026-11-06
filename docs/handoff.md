# Handoff

The lead keeps this file current. Newest state at the top. Any agent starting work reads this first.

## Current state (2026-11-02)

- First session done: setup check green, `herdr-lead` skill installed, scaffold pushed to `origin/main`, Linear MCP connected.
- No code yet. Plan is final for the MVP (`docs/plan.md`). Linear has DES-5..DES-40 with blockers.
- Wave 1 and Wave 2 done and merged to local `main`: DES-5 spec v0.1, DES-10 monorepo + CI, DES-6 error catalog (`docs/errors.md`), DES-7 sample DS + listing flow (`fixtures/listing/`).
- RFC 0001 decided: commas allowed only inside `[ ]` (decision 0003 amended).
- DES-9 in progress: spec revised to **v0.2** (not frozen). RFC 0002 decided -> decision `0005-component-model.md` (variants, `native`, `Slot`/`children`, replacement-tree screen variants; no `hidden`, no omit-when-`none`). Spec section 13 answers Q1-Q19. `fixtures/listing/` rewritten to v0.2 syntax. Codex review done, findings fixed (`.agents/handoff/DES-9-review.md`).
- Remaining for DES-9: run DES-8 (human readability sessions) on the v0.2 fixtures, revise from the findings, then freeze.
- Error catalog is at v0.2 (DES-41 merged): DAC001-DAC033, warning range DAC1xx with DAC100 (prop shadows token). Deferred to a later catalog pass: no code yet for `native` outside DS source, or `screen X extends Y` without a dot.
- Gaps with no fixture yet: composed slot projection (`children` marker), component `extends`. Open: typed-slot subtype acceptance; DS format (tokens, enums, assets, native registry) is phase 2.
- Deferred non-blocking, DES-10 review: `engines.node` too strict, package `exports` point at `src`.
- Linear: DES-5, 6, 7, 10, 41 Done. DES-9 stays open.
- Tooling notes: Codex workers can't write git metadata from a worktree (sandbox), so the lead commits for them after checking the diff. Machine Node is 26.12.0 vs `.nvmrc` 26.13.0.
- **Human:** DES-8 sessions. The kit is `docs/research/des-8-kit.md` (script, answer key, scoring, notes template). Notes go in `docs/research/des-8-notes.md`.

## First session (lead, run once)

1. Run `bash scripts/check-setup.sh` and fix anything marked MISSING.
2. Install the lead skill: `mkdir -p .claude/skills && cp -r .agents/skills/herdr-lead .claude/skills/`, then restart Claude Code so it loads.
3. Initialise git and push the scaffold (the GitHub repo `Aashu1303/design-to-code` is empty):
   ```
   git init -b main
   git remote add origin https://github.com/Aashu1303/design-to-code.git
   git add -A && git commit -m "Project scaffold: plan, decisions, agent protocol"
   ```
   Ask the human before `git push -u origin main`.
4. Check the Linear MCP is connected in Claude Code (`/mcp`). If not, ask the human to add it; until then, read tickets from the briefs in `.agents/tasks/`.
5. Start Wave 1 below.

## Work plan: Phase 0 → start of Phase 1

| Wave | Ticket | Who | Allowed files | Reviewer |
| --- | --- | --- | --- | --- |
| 1 | DES-5 Write language spec v0.1 | Claude worker | `docs/spec.md` | Codex |
| 1 | DES-10 Monorepo + CI | Codex | root config, `packages/*/package.json` + `src/index.ts` stubs, `apps/preview` stub, `.github/`, `fixtures/.gitkeep` | Claude |
| 2 | DES-6 Error message catalog | Codex | `docs/errors.md` | Claude |
| 2 | DES-7 Sample DS + listing flow | Claude worker | `fixtures/**/*.dac` | Codex |
| — | DES-8 Readability sessions | Human | notes in `docs/research/` | — |
| — | DES-9 Revise + freeze spec | Lead | `docs/spec.md`, `fixtures/` | Codex |

Wave 1 tickets don't share files, so they run in parallel. Wave 2 starts once DES-5 is merged. Briefs for DES-5, DES-6, DES-7 and DES-10 are in `.agents/tasks/`.

## Log

- 2026-11-07: Editor tooling planned: DES-42 language server (new), DES-34 now a thin VS Code client, DES-13/14/16 criteria extended for partial ASTs, name ranges, comments, symbol index, warnings.
- 2026-11-04: DES-41 merged (Codex, Claude-reviewed, 11 non-blocking fixes applied). DES-8 session kit written.
- 2026-11-02: RFC 0002 decided (decision 0005). Spec v0.2 + fixtures revised, Codex-reviewed.
- 2026-11-02: Wave 2 merged (DES-6, DES-7).
- 2026-11-02: Wave 1 merged. RFC 0001 (list commas) decided A.
- 2026-11-02: First session. Installed pnpm 12.16.1 and codex-cli 0.166.0 (were missing). Repo initialised and pushed.
- 2026-11-01: Scaffold created from the claude.ai planning conversation. See `docs/context.md`.
