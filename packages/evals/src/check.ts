import { compile, diffProjects } from '@dac/compiler';
import type { Change, CompileFile, CompileResult } from '@dac/compiler';
import { readProject } from '@dac/mcp';

import type { Task } from './tasks.js';

type Project = NonNullable<CompileResult['project']>;
type Screen = Project['screens'][number];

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

const noise = new Set(['id', 'localId', 'span', 'from']);

/** Element id -> position in the tree, so state targets compare by place, not by the id the model chose. */
function positions(screen: Screen): Map<string, string> {
  const map = new Map<string, string>();
  const walk = (nodes: unknown, prefix: string) =>
    (nodes as { id?: string; children?: unknown }[]).forEach((n, i) => {
      const at = `${prefix}${i}`;
      if (typeof n.id === 'string') map.set(n.id, at);
      if (Array.isArray(n.children)) walk(n.children, `${at}/`);
    });
  walk(screen.elements, '');
  return map;
}

/** The screen's IR without ids, spans, provenance, or the variant's declaration form. */
export function normalize(screen: Screen): unknown {
  const at = positions(screen);
  const strip = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(strip);
    if (v === null || typeof v !== 'object') return v;
    return Object.fromEntries(
      Object.entries(v)
        .filter(([k]) => !noise.has(k))
        .map(([k, x]) => [
          k,
          k === 'target' && typeof x === 'string' ? (at.get(x) ?? x) : strip(x),
        ]),
    );
  };
  const { variantOf, ...rest } = screen as Screen & {
    variantOf?: { base: string };
  };
  return strip({ ...rest, extends: variantOf?.base ?? null });
}

/** Where two normalized values first differ, or undefined when equal. */
export function firstDifference(
  a: unknown,
  b: unknown,
  path = '',
): string | undefined {
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length)
      return `${path || 'root'}: ${a.length} items, expected ${b.length}`;
    for (let i = 0; i < a.length; i++) {
      const d = firstDifference(a[i], b[i], `${path}[${i}]`);
      if (d) return d;
    }
    return undefined;
  }
  if (
    a &&
    b &&
    typeof a === 'object' &&
    typeof b === 'object' &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    const ao = a as Record<string, unknown>;
    const bo = b as Record<string, unknown>;
    for (const k of [
      ...new Set([...Object.keys(ao), ...Object.keys(bo)]),
    ].sort()) {
      const d = firstDifference(ao[k], bo[k], path ? `${path}.${k}` : k);
      if (d) return d;
    }
    return undefined;
  }
  return JSON.stringify(a) === JSON.stringify(b)
    ? undefined
    : `${path || 'root'}: ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`;
}

export interface Verdict {
  pass: boolean;
  reasons: string[];
  changes: number;
}

/**
 * Pass = project compiles, the expected diff records are present, nothing changed outside the task's
 * screens, and each task screen is structurally identical to the reference result (so wrong values,
 * wrong places and unrelated edits on those screens fail, while a different id choice does not).
 */
export function judge(
  task: Task,
  before: Project,
  beforeFiles: CompileFile[],
  afterDir: string,
): Verdict {
  const after = compileDir(afterDir);
  if (typeof after === 'string')
    return { pass: false, reasons: [after], changes: 0 };
  const expected = compile(task.reference(beforeFiles)).project;
  if (!expected) throw new Error(`reference for ${task.name} does not compile`);
  const changes = diffProjects(before, after);
  const reasons: string[] = [];
  // Pinning the edited element with an id re-materializes it, which the diff reports as remove + add.
  const replaced = (screen: string) =>
    ['element-removed', 'element-added'].every((k) =>
      changes.some((c) => c.kind === k && c.screen === screen),
    );
  for (const e of task.expect) {
    const hit =
      changes.some(
        (c: Change) =>
          c.kind === e.kind &&
          c.screen === e.screen &&
          (e.path === undefined ||
            c.path.toLowerCase().includes(e.path.toLowerCase())),
      ) ||
      (e.path === undefined && e.kind !== 'screen-added' && replaced(e.screen));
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
  for (const name of task.screens) {
    const got = after.screens.find((s) => s.name === name);
    const want = expected.screens.find((s) => s.name === name)!;
    if (!got) {
      reasons.push(`screen ${name} missing`);
      continue;
    }
    const d = firstDifference(normalize(got), normalize(want));
    if (d) reasons.push(`${name} differs from the expected result at ${d}`);
  }
  return { pass: reasons.length === 0, reasons, changes: changes.length };
}
