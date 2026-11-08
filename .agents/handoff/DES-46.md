# DES-46 handoff

Worker: Codex · Branch: `codex/DES-46` · Date: 2026-11-08

## Changes

Only timing-test files and an unexported compiler test helper changed. No production behavior or README changes.

- Algorithmic tests compare n and 8n: warm both sizes, alternate measurement order, take the minimum of nine runs per size, assert ratio <24 (linear ~8, quadratic ~64). The wider size separation and GC allowance replace a noisy 4x/<8 check observed under saturation.
- Original large-input correctness assertions remain. Lexer repeated measurements use smaller slices to avoid GC-dominated measurements; diff fixtures compile before timing.
- Product budgets retain their original numbers. `DAC_STRICT_TIMING=1 pnpm test` enforces them; default runs allow 10x. Each local `timingBudget` helper documents this. Local budget helpers avoid cross-package TypeScript rootDir issues.
- Scaling tests get 30-second runner timeouts for repeated measurements. The 50-commit log test gets 120 seconds for repository setup outside the measured budget.

## Timing assertion inventory

| Test file (under packages/) | Original | Final |
| --- | --- | --- |
| compiler/src/lexer/index.test.ts: 40k line, two cases | <500 ms | 500 ms strict / 5000 default |
| same: bad-character line, two cases | <1000 ms | n/8n ratio <24 |
| compiler/src/parser/index.test.ts: error-dense line | <1000 ms | n/8n ratio <24 |
| same: 20k elements | <3000 ms | n/8n ratio <24 |
| compiler/src/diff/index.test.ts: 4000 siblings | <1500 ms | 500/4000 siblings ratio <24 |
| mcp/src/index.test.ts: mean of five validate calls | <50 ms | 50 ms strict / 500 default |
| lsp/src/server.test.ts: maximum of five changes | <100 ms | 100 ms strict / 1000 default |
| cli/src/live.test.ts: compile + push | <500 ms | 500 ms strict / 5000 default |
| cli/src/check.test.ts: listing check | <1000 ms | 1000 ms strict / 10000 default |
| cli/src/commands.test.ts: log over 50 commits | <3000 ms | 3000 ms strict / 30000 default |

Audited every *.test.ts / *.test.tsx for performance.now, Date.now, hrtime, elapsed/duration/budget/latency/fast/linear/quadratic and less-than comparisons. Lowering's large-input test has correctness assertions only, so remains unchanged and outside the allowed scope. MCP write's Date.now sets an old mtime; preview longpress uses fake timers. Token counts, catalog ordering and summary-length comparisons are not timing budgets. Live polling and LSP fixed waits synchronize tests rather than assert performance.

## Verification

Final full suite under load: PASS, exit 0. Python started 12 `yes` processes (one per os.cpu_count()), ran `pnpm test`, then terminated and waited for every burner in finally. Output from /tmp/des46-load.log:

```text
CPU burners: 12
compiler:     12 files, 359 tests passed
vscode:        3 files,   9 tests passed
history:       1 file,    1 test passed
figma-plugin:  4 files,  68 tests passed
lsp:           1 file,   43 tests passed
mcp:           2 files,  27 tests passed
evals:         4 files,  62 tests passed
cli:           5 files,  86 tests passed
preview:       7 files,  51 tests passed
Total: 39 files, 706 tests passed
```

Final idle-ish `DAC_STRICT_TIMING=1 pnpm test`: PASS, exit 0, all 706 tests (/tmp/des46-strict-final.log). Earlier, on the busier machine, strict log failed at 6.22 s against 3 s; that requirement remains preserved.

`pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `git diff --check`: PASS. pnpm 12.16.1 matches the pin. Available Node is 26.12.0; pinned 26.13.0 is unavailable locally. No runtime installation or production changes made.

## Open questions

None. Lead spot-check/cross-review pending. Worker did not merge or change docs/handoff.md.

## Review

Pending lead review.
