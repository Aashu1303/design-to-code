import { compile, diffProjects } from '@dac/compiler';
import type { Change, CompileResult } from '@dac/compiler';
import { readProject } from '@dac/mcp';

import type { Task } from './tasks.js';

type Project = NonNullable<CompileResult['project']>;

export function compileDir(root: string): Project | string {
  const { project, diagnostics } = compile(readProject(root));
  const errors = diagnostics.filter((d) => d.severity === 'error');
  if (!project || errors.length > 0)
    return `does not compile: ${errors
      .slice(0, 3)
      .map((d) => d.message)
      .join('; ')}`;
  return project;
}

export interface Verdict {
  pass: boolean;
  reasons: string[];
  changes: number;
}

/** Compiles + expected changes present (kind, screen, path substring) + nothing changed outside the task's screens. */
export function judge(task: Task, before: Project, afterDir: string): Verdict {
  const after = compileDir(afterDir);
  if (typeof after === 'string')
    return { pass: false, reasons: [after], changes: 0 };
  const changes = diffProjects(before, after);
  const reasons: string[] = [];
  for (const e of task.expect) {
    const hit = changes.some(
      (c: Change) =>
        c.kind === e.kind &&
        c.screen === e.screen &&
        (e.path === undefined ||
          c.path.toLowerCase().includes(e.path.toLowerCase())),
    );
    if (!hit)
      reasons.push(
        `missing ${e.kind} on ${e.screen}${e.path ? ` (${e.path})` : ''}`,
      );
  }
  for (const c of changes)
    if (c.screen === null || !task.screens.includes(c.screen))
      reasons.push(
        `unexpected ${c.kind} on ${c.screen ?? 'design system'}: ${c.path}`,
      );
  const screens = Object.fromEntries(
    after.screens.map((s) => [s.name, JSON.stringify(s)]),
  );
  const extra = task.verify?.(screens);
  if (extra) reasons.push(extra);
  return { pass: reasons.length === 0, reasons, changes: changes.length };
}
