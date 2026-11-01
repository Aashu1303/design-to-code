# 0005: Multi-agent workflow with herdr

- Status: accepted
- Date: 2026-11-01
- Decided by: Aashutosh

## Decision

Claude Code and Codex work as a team inside the Herdr desktop app. Its `hc` CLI is the live channel: the lead starts workers (`hc run --bg`), waits on them (`hc wait --children`) and they report back (`hc send`). Files in this repo are the shared memory. The protocol is in `AGENTS.md` → "How the team works".

## Why

Agents don't share memory, and hc messages are short terminal text. Briefs, handoffs, RFCs and decisions as files mean nothing is lost when a pane closes or a model changes.

## Rules

- One lead (Claude Code), workers in separate git worktrees.
- Each model reviews the other's branches before merge.
- Disagreements go through `.agents/rfc/`, one round each, then the lead decides or escalates.
- This machine runs the Herdr desktop app; its CLI is `hc` (herdr-core), not the older `herdr` multiplexer. `hc --skill` prints the current manual. Codex must run with `--no-daemon` under hc.
