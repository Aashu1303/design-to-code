import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { anthropicModel, defaultModel } from './anthropic.js';
import { meetsTarget, summarize, table } from './report.js';
import { runTask } from './run.js';
import type { RunResult } from './run.js';
import { tasks } from './tasks.js';

const { values } = parseArgs({
  options: {
    runs: { type: 'string', default: '5' },
    model: { type: 'string', default: defaultModel },
    task: { type: 'string', multiple: true },
    'max-steps': { type: 'string', default: '20' },
    out: { type: 'string' },
  },
});

const apiKey = process.env['ANTHROPIC_API_KEY'];
if (!apiKey) {
  process.stderr.write(
    'dac evals: set ANTHROPIC_API_KEY to run the evals (they call the Anthropic API).\n',
  );
  process.exit(2);
}
const selected = values.task?.length
  ? tasks.filter((t) => values.task!.includes(t.name))
  : tasks;
const unknown = values.task?.filter((n) => !tasks.some((t) => t.name === n));
if (unknown?.length || selected.length === 0) {
  process.stderr.write(
    `dac evals: unknown task ${unknown?.join(', ')}. Tasks: ${tasks.map((t) => t.name).join(', ')}\n`,
  );
  process.exit(2);
}
const runs = Number(values.runs);
const maxSteps = Number(values['max-steps']);
if (
  !Number.isInteger(runs) ||
  runs < 1 ||
  !Number.isInteger(maxSteps) ||
  maxSteps < 1
) {
  process.stderr.write(
    'dac evals: --runs and --max-steps must be positive integers.\n',
  );
  process.exit(2);
}

const model = anthropicModel(values.model!, apiKey);
const results: RunResult[] = [];
for (const task of selected) {
  for (let i = 1; i <= runs; i++) {
    const r = await runTask(task, { model, maxSteps });
    results.push(r);
    process.stdout.write(
      `${task.name} #${i}: ${r.pass ? 'pass' : 'FAIL'} (${r.steps} steps)${r.pass ? '' : ` ${r.reasons.join('; ')}`}\n`,
    );
  }
}
const summaries = summarize(results);
process.stdout.write(`\n${table(summaries)}\n`);
const out = values.out ?? `eval-results-${Date.now()}.json`;
writeFileSync(
  out,
  JSON.stringify(
    {
      model: model.id,
      runs,
      date: new Date().toISOString(),
      summaries,
      results,
    },
    null,
    2,
  ) + '\n',
);
process.stdout.write(`\nResults written to ${out}\n`);
process.exit(summaries.every(meetsTarget) ? 0 : 1);
