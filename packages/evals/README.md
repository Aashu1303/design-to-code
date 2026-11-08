# @dac/evals

Measures how often a model succeeds at design edits through the MCP server alone. Target (PRD): at least 4 of 5 runs per task.

Each run copies `fixtures/listing` to a fresh temp folder, starts `dac-mcp` on it over stdio, gives the model only the MCP tools (a tool loop with a step limit), then diffs the project before and after with `diffProjects`.

A run passes when:

1. the model finished within the step limit,
2. the project still compiles,
3. every expected change is present (matched loosely: kind, screen, and a substring of the change path),
4. nothing changed outside the task's screens (design system changes count as unexpected),
5. the task's optional `verify` check holds (used by the variant tasks).

## Run

```sh
export ANTHROPIC_API_KEY=...
pnpm --filter @dac/evals eval [--runs 5] [--model claude-sonnet-5-5] [--task change-variant] [--max-steps 20] [--out results.json]
```

`--task` can repeat. Without a key the command exits with code 2 and a message. It prints a line per run, a pass-rate table, and writes results JSON (default `eval-results-<timestamp>.json` in the current folder). Exit code 1 if any task is under 80%.

Unit tests (`pnpm --filter @dac/evals test`) use a scripted fake model and need no network or key.

## Tasks

`add-component`, `change-variant`, `add-state`, `add-navigation`, `reorder-section`, and two variant-ideation tasks, `variant-compact` and `variant-host-first`, which create `screen ListingDetail.<name> extends ListingDetail`.

## Add a task

Append to `tasks` in `src/tasks.ts`:

```ts
{
  name: 'my-task',
  prompt: 'What to ask the model, in plain words.',
  screens: ['ListingDetail'],      // screens it may change
  expect: [{ kind: 'element-added', screen: 'ListingDetail', path: 'Pets' }],
  verify: (screens) => undefined,  // optional; screens maps name -> IR JSON, return a failure reason
}
```

Find the right `kind` and `path` by making the edit by hand and running `pnpm exec dac diff --json`. Add a passing and a failing case to `src/eval.test.ts` with the scripted model.

## Baseline

Not recorded yet: no `ANTHROPIC_API_KEY` was available when this was built. Run the command above and paste the table here.

| task | pass | rate |
| ---- | ---- | ---- |
| TBD  |      |      |
