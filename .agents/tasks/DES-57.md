# DES-57: Follow-ups from the DES-55 and DES-56 reviews

Assignee: codex   Reviewer: claude
Branch: codex/DES-57   Worktree: ../design-to-code-codex-DES-57

Read `.agents/handoff/DES-55.md` (Re-review nits) and `.agents/handoff/DES-56.md` (Review, Non-blocking 2-6).

1. DAC008 suggestions include the size keywords `fill` and `hug` (`width: fil` → "Did you mean `fill`?").
2. For an element whose component is unknown, skip only its property-name and value checks; still report unknown component references inside its properties (`leading: Foo`).
3. `docs/errors.md`: state the suggestion rule once in the preamble (short names: one edit, never a single-letter swap; ties: no suggestion), remove the per-entry copies, document DAC018 and DAC046 suggestions, update the DAC004/DAC009 example outputs to the real text.
4. Fixtures: one DAC004 near miss with the suggestion, one tie with none; assert the `suggestion` data field.
5. `apps/preview/src/App.test.tsx`: await the settled failed request before clicking Close; assert the dark placeholder's computed text colour and role precedence.

## Allowed files
packages/compiler/** , packages/lsp/** , apps/preview/src/App.test.tsx , docs/errors.md , fixtures/errors/** , .agents/handoff/DES-57.md

## Acceptance criteria
- [ ] Each item has a test or fixture
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit, write .agents/handoff/DES-57.md, report with `hc send t1 'DES-57 done: <one line>'`, and stop.
