# Handoff

The lead keeps this file current. Newest state at the top. Any agent starting work reads this first.

## Current state (2026-11-02)

- First session done: setup check green, `herdr-lead` skill installed, scaffold pushed to `origin/main`, Linear MCP connected.
- No code yet. Plan is final for the MVP (`docs/plan.md`). Linear has DES-5..DES-40 with blockers.
- Wave 1 and Wave 2 done and merged to local `main`: DES-5 spec v0.1, DES-10 monorepo + CI, DES-6 error catalog (`docs/errors.md`), DES-7 sample DS + listing flow (`fixtures/listing/`).
- RFC 0001 decided: commas allowed only inside `[ ]` (decision 0003 amended).
- Next: DES-8 (human readability sessions), then DES-9 (lead: revise + freeze spec). Nothing in progress.
- DES-9 inputs: `docs/spec.md` section 13 (19 open questions; Q1 is closed by RFC 0001), `fixtures/listing/NOTES.md` (blocking: no variant syntax, no native components, no slots, empty variant inexpressible; also component refs can't supply required props, DS/token loading unspecified). Fixtures are parse-valid only until the spec closes these. Item 7 in NOTES (omit element when prop is `none`) needs an RFC against decision 0002.
- Deferred non-blocking, DES-6 review: add a code for stray comma outside `[ ]`; fix template gutter width; plainer wording in DAC002/004/011; split variant-of-variant from DAC013; reserve a warning code range; fix odd hint examples (`go Home` from Home).
- Deferred non-blocking, DES-10 review: `engines.node` too strict, package `exports` point at `src`.
- Linear: DES-5, DES-10 Done. DES-6, DES-7 Done (this session).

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

- 2026-11-02: Wave 2 merged (DES-6, DES-7).
- 2026-11-02: Wave 1 merged. RFC 0001 (list commas) decided A.
- 2026-11-02: First session. Installed pnpm 12.16.1 and codex-cli 0.166.0 (were missing). Repo initialised and pushed.
- 2026-11-01: Scaffold created from the claude.ai planning conversation. See `docs/context.md`.
