# .agents

Working files for the agent team. See `AGENTS.md` → "How the team works" for the loop.

- `tasks/DES-<n>.md`: briefs, written by the lead
- `handoff/DES-<n>.md`: results, written by the worker; review notes appended by the reviewer
- `rfc/NNNN-<topic>.md`: open design questions with each model's position

## Brief template

```
# DES-<n>: <title>

Linear: https://linear.app/design-to-code/issue/DES-<n>
Assignee: <claude|codex>   Reviewer: <codex|claude>
Branch: <agent>/DES-<n>    Worktree: ../design-to-code-<agent>-DES-<n>

## Goal
One or two sentences.

## Read first
- AGENTS.md
- <relevant docs/decisions, spec sections>

## Allowed files
- <exact paths or globs; touch nothing else>

## Acceptance criteria
- [ ] ...

## Out of scope
- ...

## When done
Write .agents/handoff/DES-<n>.md and stop.
```

## Handoff template

```
# Handoff: DES-<n>

Agent: <claude|codex>   Branch: <branch>   Commit: <sha>

## What changed
## Decisions I made (and why)
## Open questions
## How to verify
## Review
<reviewer appends findings here: blocking / non-blocking>
```

## RFC template

```
# RFC NNNN: <question>

Opened by: <agent>   Date:   Status: open | decided | escalated

## Question
## Options
## Position (claude)
## Position (codex)
## Outcome
```
