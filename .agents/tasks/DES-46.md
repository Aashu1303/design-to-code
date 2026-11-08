# DES-46: Make timing tests robust to machine load

Assignee: codex   Reviewer: claude (lead spot-check)
Branch: codex/DES-46   Worktree: ../design-to-code-codex-DES-46

## Goal
Several tests assert absolute wall-clock budgets (e.g. lexer "bad-character lines stay within a linear scanning budget", CLI "log over 50 commits is fast", parser/lower large-input tests, LSP diagnostics <100 ms, preview compile+push <500 ms). They fail whenever the machine is busy (seen at load average 50 from macOS background work), so they will be flaky in CI and on other machines. Keep them catching real regressions (quadratic behaviour, missing caches) without depending on machine speed.

## Allowed files
- Only `*.test.ts` / `*.test.tsx` files that contain timing assertions, in any package, plus a small shared helper if useful (e.g. packages/compiler/src/test-timing.ts, not exported from the package index)
- .agents/handoff/DES-46.md

Do not change production code or thresholds' intent.

## Acceptance criteria
- [ ] Find every timing assertion in the repo (grep performance.now / Date.now / budget / ms comparisons in tests); list them in the handoff
- [ ] Scaling checks: measure the same operation at size n and k·n and assert the ratio stays near-linear (e.g. time(4n)/time(n) < 8), using the minimum of a few repetitions to remove noise; this catches quadratic regressions regardless of machine speed
- [ ] Absolute budgets that are product requirements (LSP < 100 ms, preview < 500 ms, dac log 50 commits < 3 s, dac check < 1 s) keep their number but only fail when `DAC_STRICT_TIMING=1`; otherwise they use a generous multiple (e.g. 10x) so only pathological slowness fails. Document the env var in the root README Development section is NOT allowed (out of scope); put it in the handoff and a comment in the helper
- [ ] Prove robustness: run the full suite while a CPU burner runs (e.g. `yes > /dev/null` on all cores for the duration, killed afterwards) and paste the result; and run with DAC_STRICT_TIMING=1 on an idle-ish machine
- [ ] Full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## When done
Commit, write .agents/handoff/DES-46.md, report with `hc send`, and stop.
