# Handoff: DES-6

Agent: codex   Branch: codex/DES-6   Commit: see the DES-6 commit containing this file (`git log -1 --oneline`)

## What changed

Added `docs/errors.md`: diagnostic fields and rendering, error/warning distinction, reporting priority, and DAC001–DAC014. All 14 required cases have minimal bad excerpts, exact one-sentence messages, concrete hints, source locations and code frames. Shared DS/profile assumptions are explicit for future failing fixtures.

## Decisions I made (and why)

- Sequential codes cover the required cases; this initial catalog is not exhaustive.
- Columns are 1-based Unicode code points; a visible tab marker makes frames reproducible.
- All required failures are errors; no warning conditions were invented beyond the draft spec.
- Examples follow the current draft spec, including explicit screen-level override ids and one-level inheritance; DES-9 questions remain unresolved.
- Changed only the allowed catalog and this requested handoff. No implementation or lead-owned files changed; no agents started.

## Open questions

- Claude cross-review is pending for the lead to arrange.
- DES-9 may revise draft-spec rules; messages should follow the resolved rules.
- Available Node is v26.12.0 rather than `.nvmrc` v26.13.0. Checks passed with that version; exact pinned-version verification remains for lead/CI.

## How to verify

- Compare `docs/errors.md` with `.agents/tasks/DES-6.md` and `docs/spec.md`.
- Verified all 14 diagnostic locations and inspected frame alignment.
- `pnpm test`: passed (six scaffold tests).
- `pnpm lint`: passed.
- `pnpm typecheck`: passed.
- `pnpm format:check`: passed (the repository command excludes Markdown).
- `git diff --check`: passed before commit.
- Initial dependency access failed in the sandbox; escalated `pnpm install --frozen-lockfile` succeeded before final checks.

## Review

Pending Claude cross-review.
