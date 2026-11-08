import { compile, parse } from '@dac/compiler';
import type { SourceRange, ast } from '@dac/compiler';

import type { Analysis, Entry } from './analysis.js';

export interface Place {
  file: string;
  range: SourceRange;
}

const place = (e: Entry): Place => ({ file: e.file, range: e.range });

export function definitions(analysis: Analysis, at: Entry): Place[] {
  const decls = (analysis.byKey.get(at.key) ?? []).filter((e) => e.declaration);
  // A name declared on the screen itself shadows what it inherits.
  const own = decls.filter((e) => e.file === at.file);
  return (at.kind === 'id' || at.kind === 'state') && own.length
    ? own.map(place)
    : decls.map(place);
}

export function references(
  analysis: Analysis,
  at: Entry,
  includeDeclaration: boolean,
): Place[] {
  return (analysis.byKey.get(at.key) ?? [])
    .filter((e) => includeDeclaration || !e.declaration)
    .map(place);
}

/** Why `at` cannot be renamed, or undefined when it can. */
export function renameBlocker(
  analysis: Analysis,
  at: Entry,
): string | undefined {
  if (at.kind === 'part') return 'Part rename is not supported yet.';
  if (!definitions(analysis, at).length)
    return `${at.name} has no declaration in this project, so there is nothing to rename.`;
  return undefined;
}

const probes: Record<Entry['kind'], (name: string) => string> = {
  part: (n) => `component X native\n  parts\n    ${n}\n`,
  component: (n) => `component ${n}\n  Stack\n`,
  screen: (n) => `screen ${n}\n  Stack\n`,
  profile: (n) => `profile ${n}\n  platform: web\n`,
  variant: (n) => `component X\n  variant ${n}\n    Stack\n`,
  state: (n) => `screen X\n  state ${n}\n    Stack\n`,
  id: (n) => `screen X\n  Stack\n    id: ${n}\n`,
  token: (n) => `screen X\n  Stack\n    gap: ${n}\n`,
};

/** The name as the parser reads it in the position `kind` names occupy. */
function parsedName(node: ast.Node | undefined, kind: Entry['kind']) {
  if (!node || !('kind' in node)) return undefined;
  if (kind === 'id' || kind === 'token') {
    const p = 'body' in node ? node.body[0] : undefined;
    const value = p && 'value' in p ? p.value : undefined;
    return value?.kind === 'name' ? value.text : undefined;
  }
  if (!('body' in node)) return undefined;
  if (kind === 'variant' || kind === 'state') {
    const child = node.body[0];
    return child && 'name' in child ? child.name?.text : undefined;
  }
  return node.name?.text;
}

/** Asks the compiler's parser whether `name` is acceptable for `kind`. */
export function checkNewName(
  kind: Entry['kind'],
  name: string,
): string | undefined {
  const { ast: tree, diagnostics } = parse(probes[kind](name), 'rename.dac');
  const [first] = diagnostics.filter((d) => d.code !== 'DAC001');
  let node: ast.Node | undefined = tree.body[0];
  if (kind === 'id' || kind === 'token') {
    const element = node && 'body' in node ? node.body[0] : undefined;
    node = element;
  }
  if (!first && parsedName(node, kind) === name) return undefined;
  return `${name} is not a valid ${kind} name${first ? `: ${first.message}` : ''}`;
}

const errorCounts = (list: { code: string; severity: string }[]) => {
  const counts = new Map<string, number>();
  for (const d of list)
    if (d.severity === 'error')
      counts.set(d.code, (counts.get(d.code) ?? 0) + 1);
  return counts;
};

/** Applies the edits to copies of the sources and reports a diagnostic they introduce. */
export function dryRun(
  analysis: Analysis,
  places: Place[],
  newName: string,
): string | undefined {
  const files = [...analysis.files.values()].map(({ path, text }) => {
    const mine = places
      .filter((p) => p.file === path)
      .sort((a, b) => b.range.start.offset - a.range.start.offset);
    let source = text;
    for (const { range } of mine)
      source =
        source.slice(0, range.start.offset) +
        newName +
        source.slice(range.end.offset);
    return { path, source };
  });
  const before = errorCounts(analysis.diagnostics);
  const after = compile(files).diagnostics;
  const counts = errorCounts(after);
  for (const [code, n] of counts)
    if (n > (before.get(code) ?? 0)) {
      const d = after.find((x) => x.code === code && x.severity === 'error')!;
      return `Renaming to ${newName} would introduce ${code}: ${d.message}`;
    }
  return undefined;
}

/** Renames every spelling of `at` that the symbol index links to its declaration. */
export function renameEdits(analysis: Analysis, at: Entry): Place[] {
  return references(analysis, at, true);
}
