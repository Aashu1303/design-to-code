# @dac/evals

Measures how often a model succeeds at design edits through the MCP server alone. Target (PRD): at least 4 of 5 runs per task.

Each run copies `fixtures/listing` to a fresh temp folder, starts `dac-mcp` on it over stdio, gives the model only the MCP tools (a tool loop with a step limit), then diffs the project before and after with `diffProjects`.

A run passes when:

1. the model ended its turn (`end_turn`) within the step limit; `max_tokens`, `refusal` and any other stop reason fail the run, and a truncated tool call is not executed,
2. the project still compiles,
3. every expected diff record is present (kind, screen, and where given a path substring),
4. nothing changed outside the task's screens (design system changes count as unexpected),
5. each task screen has the same IR as the task's reference result, ignoring element ids, source spans, provenance and the variant's declaration form. State targets compare by tree position, so a different id for the edited element is fine. Wrong values, a wrong place or order, an unrelated edit on the screen, or a variant that differs from its base by more than the request all fail. Variants must also extend the right base.

Pinning the edited element with an `id` makes the diff report it as removed + added; that also satisfies an expectation that has no path.

## Run

```sh
export ANTHROPIC_API_KEY=...
pnpm --filter @dac/evals eval [--runs 5] [--model claude-sonnet-5-5] [--task change-variant] [--max-steps 20] [--out results.json]
```

`--task` can repeat. It prints a line per run, a pass-rate table, and writes results JSON (default `eval-results-<timestamp>.json` in the current folder). Exit codes of the script itself: 0 all tasks at or above 80%, 1 some task below, 2 bad usage or no `ANTHROPIC_API_KEY`.

`pnpm --filter` wraps a failing script in its own error, so through it every non-zero code shows up as exit 1. To get the script's real code, run it directly:

```sh
cd packages/evals && pnpm exec tsx src/cli.ts [options]
```

Unit tests (`pnpm --filter @dac/evals test`) use a scripted fake model and a mocked SDK client; they need no network or key.

## Tasks

`add-component`, `change-variant`, `add-state`, `add-navigation`, `reorder-section`, and two variant-ideation tasks, `variant-compact` and `variant-host-first`, which create `screen ListingDetail.<name> extends ListingDetail`.

`add-component` adds an `AttributeRow` ("Pets") to the attributes list rather than a HostCard, because the sample `ListingDetail` already has a HostCard under the attributes (lead decision). `add-state` works on `ContactSheet`: a new state on `ListingDetail` would also have to satisfy `ListingDetail.empty`.

## Add a task

Append to `tasks` in `src/tasks.ts`:

```ts
{
  name: 'my-task',
  prompt: 'What to ask the model, in plain words.',
  screens: ['ListingDetail'],  // screens it may change
  expect: [{ kind: 'element-added', screen: 'ListingDetail', path: 'Pets' }],
  reference: (files) => /* the canonical edit: fixture files in, edited files out */,
}
```

Find the right `kind` by making the edit by hand and running `pnpm exec dac diff --json`. Then add a case to `src/tasks.test.ts`: an equivalent-correct variation, wrong results, and an unrelated edit. The test checks that the reference itself passes.

## Baseline

Not recorded yet: no `ANTHROPIC_API_KEY` was available when this was built. Run the command above and paste the table here.

| task | pass | rate |
| ---- | ---- | ---- |
| TBD  |      |      |
