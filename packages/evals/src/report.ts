import type { RunResult } from './run.js';

export interface Summary {
  task: string;
  runs: number;
  passes: number;
  avgSteps: number;
}

export function summarize(results: RunResult[]): Summary[] {
  const names = [...new Set(results.map((r) => r.task))];
  return names.map((task) => {
    const rs = results.filter((r) => r.task === task);
    return {
      task,
      runs: rs.length,
      passes: rs.filter((r) => r.pass).length,
      avgSteps: rs.reduce((n, r) => n + r.steps, 0) / rs.length,
    };
  });
}

/** PRD target: at least 4 of 5 runs per task, i.e. 80%. */
export const meetsTarget = (s: Summary) => s.passes / s.runs >= 0.8;

export function table(summaries: Summary[]): string {
  const rows = summaries.map((s) => [
    s.task,
    `${s.passes}/${s.runs}`,
    `${Math.round((100 * s.passes) / s.runs)}%`,
    s.avgSteps.toFixed(1),
    meetsTarget(s) ? 'ok' : 'below 80%',
  ]);
  const all = [['task', 'pass', 'rate', 'avg steps', 'target'], ...rows];
  const widths = all[0]!.map((_, i) =>
    Math.max(...all.map((r) => r[i]!.length)),
  );
  return all
    .map((r) =>
      r
        .map((c, i) => c.padEnd(widths[i]!))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
}
