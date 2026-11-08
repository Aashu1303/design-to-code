# DES-35 handoff: AI edit eval set

Branch `claude/DES-35`. New workspace package `@dac/evals` (`packages/evals`), root `tsconfig.json` reference, `pnpm-lock.yaml` (`@anthropic-ai/sdk` ^1.6.0).

## What changed

- `src/tasks.ts`: 7 tasks on a temp copy of `fixtures/listing`: add-component, change-variant, add-state, add-navigation, reorder-section, variant-compact, variant-host-first. Each has a prompt, `expect` (kind + screen + path substring, matched loosely against `diffProjects` records), `screens` (where changes are allowed) and an optional `verify` over the after-IR.
- `src/check.ts` `judge`: pass = compiles + every expected change present + no change outside the task's screens (DS changes count as unexpected) + `verify`.
- `src/agent.ts`: tool loop with step limit, model sees only the MCP tools. `src/run.ts`: fresh temp copy per run, starts `dac-mcp` over stdio (`connectStdio`), injectable `connect` for tests. `src/anthropic.ts`: SDK adapter (default `claude-sonnet-5-5`). `src/cli.ts`: `pnpm --filter @dac/evals eval [--runs 5] [--model id] [--task name] [--max-steps 20] [--out file]`; exits 2 with a message without `ANTHROPIC_API_KEY`; prints a per-task table, writes results JSON; exit 1 if any task is under 80%.
- Tests (9, no network): scripted fake model with pass, wrong-edit fail, no-change fail, step limit, rejected write, variant pass/fail, summary table, and a real stdio start of dac-mcp.

## Decisions / deviations

- **add-component**: the brief says "HostCard under the attributes", but `ListingDetail` already has a HostCard there. The task adds an `AttributeRow` ("Pets") to the attributes list instead. Say if you want a different component or a different fixture.
- **add-state** targets `ContactSheet`, not `ListingDetail`: a new state on ListingDetail needs an element id that `ListingDetail.empty` (replacement tree) lacks, so it fails to compile for reasons outside the model's reach. Adding an id to the button also shows as remove + add of that element, which is why matching is loose.
- Variants must keep ids that the base's states use (`save`) and cannot redeclare states; the variant tasks exercise that.
- Unit tests call the in-process MCP server; only `stdio.test.ts` spawns `dac-mcp`.

## Not done

- **No baseline**: no `ANTHROPIC_API_KEY` in this environment. README has a placeholder table. Real-model runs are untested: the Anthropic adapter (`anthropic.ts`) and `cli.ts` loop are only typechecked.
- `pnpm install` / `pnpm add` print `ERR_PNPM_IGNORED_BUILDS` for `@vscode/vsce-sign` (pre-existing, unrelated); packages were still installed.

## Verify

`pnpm test && pnpm lint && pnpm typecheck && pnpm format:check` all pass. `env -u ANTHROPIC_API_KEY pnpm --filter @dac/evals eval` exits 2 with the message.

## Review

(pending, Codex)
