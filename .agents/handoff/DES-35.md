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

### Codex review — 2026-11-08

Reviewed `git diff main...HEAD` on `claude/DES-35` against the brief and AGENTS.md. Changes requested.

- **Blocking (P1): task predicates accept incorrect outcomes and collateral edits** — `packages/evals/src/tasks.ts:25-66`, `src/check.ts:29-49`. The judge checks kind/screen/path but never the requested values, destination, parent or ordering; all other edits on the allowed screen are accepted. Temporary-copy probes returned `pass: true` for Cancel changed to **primary**, a Pets row outside the attributes list with icon heart/value Forbidden, state sent with label **Wrong text**, and HostCard `on tap: back`. A correct Cancel-to-secondary edit plus an unrelated host-name change also passes. Moving HostCard before NavBar passes without checking its destination. Add structured IR/diff assertions for each requested outcome and reject additional semantic changes within the target screen, allowing only necessary supporting edits (such as adding a state target id). Cover every task with correct, equivalent-correct, wrong-result and unrelated-edit cases; the current wrong-edit test only exercises another screen.
- **Blocking (P1): variant checks are JSON substring searches and do not preserve the described screen** — `packages/evals/src/tasks.ts:69-94`, `src/check.ts:50-54`. `variant-compact` passes after deleting the entire attributes list as well as ImagePager, provided HostCard remains. `variant-host-first` passes with the original host placement when only the button text changes. Both were reproduced on compiling extending variants. They also do not verify the inheritance relationship, and the host-first phrase may occur anywhere in serialized IR. Compare typed variant IR against the base with only the requested differences allowed; inspect component identity, button props and sibling order structurally. Keep the semantic diff as the judging basis rather than serialized text matching.
- **Blocking (P2): Anthropic stop reasons are discarded** — `packages/evals/src/anthropic.ts:23-36`, `src/agent.ts:23-28`, `src/types.ts:31-38`. Every response without a tool block becomes `finished: true`, including `max_tokens`, refusal, or other incomplete stops. After a successful edit, a truncated final response can therefore count as a completed pass; a truncated tool-use response can also be executed/replayed as though complete. Preserve stop_reason in the model response, distinguish end_turn/tool_use from incomplete/error stops, and fail or explicitly retry token exhaustion with a bounded policy. Add adapter tests with mocked SDK responses, including multiple calls, tool errors and truncated output. Official reference: https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons . Ordinary tool_use/tool_result ids, grouping into the next user message, is_error handling and the step limit are otherwise correct; max_tokens is explicitly 4096. SDK/network exceptions become failed runs and cleanup runs, but no real API baseline was attempted.
- **Blocking (P2): tools/list failure leaks the spawned MCP client** — `packages/evals/src/run.ts:19-28`. If listTools throws after a successful connection, connectStdio rejects before returning the client; runTask's close-finally is never entered. A probe replacing Client.listTools with a throwing stub observed zero close calls; the reviewer explicitly closed that probe client afterward. Wrap initialization/listing in a catch that awaits client.close before rethrowing, and test this path. The SDK handles initialize failures itself, but does not cover this later listing failure.
- **Blocking (P2): the required pnpm command does not exit 2** — `packages/evals/README.md:24`, `src/cli.ts:23-29`. Outside the sandbox (tsx needs its local IPC pipe), `env -u ANTHROPIC_API_KEY pnpm --filter @dac/evals eval` prints the clear key message and a child exit-2 diagnostic, but the actual command exits **1** (`ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL`). Direct `node --import ./node_modules/tsx/dist/loader.mjs src/cli.ts` from packages/evals exits 2. Resolve or explicitly agree the launcher contract and correct the README/handoff claim; the exact requested command's status is not 2 in this environment.
- **Non-blocking (P2): error results erase completed work counters** — `packages/evals/src/run.ts:93-100`. Any later model/close error reports steps/toolCalls as zero even after earlier successful turns, biasing avgSteps in the JSON and summary. Preserve accumulated counters on failed runs.
- **Non-blocking: brief deviation needs lead disposition.** add-component substitutes AttributeRow for the specified HostCard. The existing HostCard makes the motivation understandable, and the deviation is disclosed, but this does not literally fulfill that acceptance item.

Validation: `pnpm test` passed (689 tests, including all 9 eval tests and the real stdio spawn), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` passed. Machine Node is 26.12.0 versus .nvmrc 26.13.0; the pinned version was not available in the usual nvm location. Additional read-only probes used fresh temporary fixture copies and removed them afterward. Two consecutive runTask probes used distinct roots, removed both roots and closed both clients. A correct reorder also passed. The semantic judge genuinely calls compile + diffProjects, and outside-screen/DS changes are rejected; the defects above concern insufficient outcome checks and variant string matching. No production files or tests were changed.

Results JSON inspected: `{ model, runs, date, summaries: [{ task, runs, passes, avgSteps }], results: [{ task, pass, reasons, steps, toolCalls }] }`, with numeric counters and ISO date; no secrets are serialized. README documents invocation, repeated task filters, task creation, exit policy and the absent baseline. Full real-model results JSON was not generated without a key. The original Verify exit-status claim above is superseded by this review's observed wrapper/direct distinction.

## Fixes

All Codex blocking items fixed; tests run per step, then the full `pnpm test`, `lint`, `typecheck`, `format:check` pass.

1. **Outcome checks.** Tasks no longer use substring predicates. Each has a `reference(files)` (the canonical edit); `judge` compiles it and requires every task screen to match the reference IR after normalization (ids, spans, provenance and variant form stripped; state targets compared by tree position, so any id choice works). Wrong values, wrong parent/order, and unrelated edits on the screen fail. Diff expectations stay as a loose gate (kind + screen, path only where stable; remove + add also counts, since pinning the edited element re-materializes it). `src/tasks.test.ts` runs, for all 7 tasks: reference, equivalent-correct, 2 wrong results (for example Cancel→primary, Pets outside the list, wrong state label, tap→back, host card before the nav bar), and unrelated edit. Fixes the reviewer's reproduced false passes.
2. **Variants.** `variantOf.base` is part of the compared IR; compact must equal the base minus only the pager (dropping the attributes fails), host-first must equal the base with the host card after the nav bar and the button label changed. No JSON substring matching left (`verify` removed).
3. **Stop reasons.** `Model.respond` returns `{ content, stop }`; adapter maps `end_turn`, `tool_use`, `max_tokens`, `refusal`, everything else to `other`. Only `end_turn` finishes; other stops fail the run (no retry, by choice) and a truncated tool call is not executed. `anthropicModel` takes an injectable client; `anthropic.test.ts` mocks the SDK: stop mapping, block mapping, multi-call and `is_error` tool results, truncation, SDK error.
4. **MCP client leak.** `connectStdio` closes the client when `listTools` fails (test with a stubbed `listTools`, asserts `close` once).
5. **Exit code.** CLI keeps exit 2 without a key. README now says `pnpm --filter` reports every failure as 1 and gives the direct command, `cd packages/evals && pnpm exec tsx src/cli.ts` (checked: exit 2).
6. **Non-blocking counter.** Steps/tool calls are kept in a shared progress object, so failed runs report what they did (test).

The AttributeRow substitution for add-component is noted in the README. Still no real-model baseline or live Anthropic run (no key).
