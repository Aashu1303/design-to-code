# DES-56: "Did you mean" hints and no cascading errors for unknown names

Assignee: codex   Reviewer: claude
Branch: codex/DES-56   Worktree: ../design-to-code-codex-DES-56

## Goal
From the Rasoi QA (`.agents/qa/DES-48.md`, item 9): typing `AppButon.primary` gives DAC004 with a generic hint plus a second DAC005 for every property on it. Designers and AI need the obvious fix.

1. For unknown names (component, variant, prop, token, screen, state, enum value, asset, part), add a "Did you mean `X`?" hint when one candidate is clearly closest (Damerau-Levenshtein ≤ 2 or case-insensitive match; ties: no suggestion). Use the compiler metadata API as the candidate source.
2. Suppress follow-on errors on an element whose component is unknown (no DAC005 per property on `AppButon`).
3. Expose the suggestion in the diagnostic data so the LSP can offer a quick fix "Replace with `AppButton`"; add that code action in `packages/lsp`.
4. Update the relevant `docs/errors.md` entries; existing fixtures keep their codes (update expected hint text where it changes).

## Allowed files
packages/compiler/** , packages/lsp/** , docs/errors.md , fixtures/errors/** , .agents/handoff/DES-56.md

## Acceptance criteria
- [ ] Tests for each name kind, ties, and no-suggestion cases
- [ ] `AppButon` in a Rasoi copy gives exactly one diagnostic with "Did you mean `AppButton`?"
- [ ] LSP quick fix test
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit, write .agents/handoff/DES-56.md, report with `hc send t1 'DES-56 done: <one line>'`, and stop.
