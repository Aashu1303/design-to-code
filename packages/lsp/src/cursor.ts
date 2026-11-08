import type { SourceRange, ast } from '@dac/compiler';

import type { Analysis } from './analysis.js';

export interface Pos {
  line: number;
  character: number;
}

/** Inclusive of the end, so a cursor right after a name still counts. */
export function within(r: SourceRange, p: Pos): boolean {
  const line = p.line + 1;
  const column = p.character + 1;
  if (line < r.start.line || line > r.end.line) return false;
  if (line === r.start.line && column < r.start.column) return false;
  if (line === r.end.line && column > r.end.column) return false;
  return true;
}

export const isBlock = (n: ast.Node): n is ast.Block => 'body' in n;
export const blocksOf = (b: { body: ast.Node[] }) => b.body.filter(isBlock);
export const propertiesOf = (b: ast.Block) =>
  b.body.filter((n): n is ast.Property => n.kind === 'property');
export const propertyNamed = (b: ast.Block, name: string) =>
  propertiesOf(b).find((p) => p.name.text === name);

export type Hit =
  | {
      kind: 'block';
      block: ast.Block;
      part: 'name' | 'variant';
      chain: ast.Block[];
    }
  | {
      kind: 'base';
      block: ast.Block;
      ref: ast.Reference;
      part: 'name' | 'variant';
      chain: ast.Block[];
    }
  | {
      kind: 'property';
      prop: ast.Property;
      owner: ast.Block;
      chain: ast.Block[];
    }
  | {
      kind: 'value';
      value: ast.Value;
      prop: ast.Property;
      owner: ast.Block;
      chain: ast.Block[];
    }
  | {
      kind: 'action';
      action: ast.Action;
      part: 'screen' | 'variant' | 'state' | 'presentation';
      owner: ast.Block;
      chain: ast.Block[];
    };

function inValue(
  v: ast.Value,
  p: Pos,
  prop: ast.Property,
  owner: ast.Block,
  chain: ast.Block[],
): Hit | undefined {
  if (!within(v.range, p)) return undefined;
  if (v.kind === 'list') {
    for (const item of v.items) {
      const hit = inValue(item, p, prop, owner, chain);
      if (hit) return hit;
    }
    return undefined;
  }
  return { kind: 'value', value: v, prop, owner, chain };
}

function inNode(n: ast.Node, p: Pos, chain: ast.Block[]): Hit | undefined {
  if (!within(n.range, p)) return undefined;
  const owner = chain.at(-1);
  if (isBlock(n)) {
    if (n.name && within(n.name.range, p))
      return { kind: 'block', block: n, part: 'name', chain: [...chain, n] };
    if (n.variant && within(n.variant.range, p))
      return { kind: 'block', block: n, part: 'variant', chain: [...chain, n] };
    if (n.base?.name && within(n.base.name.range, p))
      return {
        kind: 'base',
        block: n,
        ref: n.base,
        part: 'name',
        chain: [...chain, n],
      };
    if (n.base?.variant && within(n.base.variant.range, p))
      return {
        kind: 'base',
        block: n,
        ref: n.base,
        part: 'variant',
        chain: [...chain, n],
      };
    for (const child of n.body) {
      const hit = inNode(child, p, [...chain, n]);
      if (hit) return hit;
    }
    return undefined;
  }
  if (!owner) return undefined;
  if (n.kind === 'property') {
    if (within(n.name.range, p))
      return { kind: 'property', prop: n, owner, chain };
    return n.value && inValue(n.value, p, n, owner, chain);
  }
  if (n.kind === 'interaction' && n.action) {
    const a = n.action;
    const t = a.target;
    if (a.kind === 'go' && t && 'kind' in t) {
      if (t.name && within(t.name.range, p))
        return { kind: 'action', action: a, part: 'screen', owner, chain };
      if (t.variant && within(t.variant.range, p))
        return { kind: 'action', action: a, part: 'variant', owner, chain };
    }
    if (a.kind === 'state' && t && !('kind' in t) && within(t.range, p))
      return { kind: 'action', action: a, part: 'state', owner, chain };
    if (a.presentation && within(a.presentation.range, p))
      return { kind: 'action', action: a, part: 'presentation', owner, chain };
  }
  return undefined;
}

export function locate(file: ast.File | undefined, p: Pos): Hit | undefined {
  for (const n of file?.body ?? []) {
    const hit = inNode(n, p, []);
    if (hit) return hit;
  }
  return undefined;
}

/** The blocks from the top level down to the one whose header is on `line` (1-based). */
export function chainAtLine(
  file: ast.File | undefined,
  line: number,
): ast.Block[] | undefined {
  const walk = (
    nodes: ast.Node[],
    chain: ast.Block[],
  ): ast.Block[] | undefined => {
    for (const b of nodes.filter(isBlock)) {
      if (b.range.start.line > line || b.range.end.line < line) continue;
      if (b.range.start.line === line) return [...chain, b];
      const inner = walk(b.body, [...chain, b]);
      if (inner) return inner;
    }
    return undefined;
  };
  return walk(file?.body ?? [], []);
}

/** Every screen block in the project with the file it came from. */
export function screens(analysis: Analysis) {
  return [...analysis.files.values()].flatMap((f) =>
    blocksOf(f.ast ?? { body: [] })
      .filter((b) => b.kind === 'screen' && b.name)
      .map((block) => ({ block, file: f.path })),
  );
}

export const screenName = (b: ast.Block) =>
  b.variant ? `${b.name!.text}.${b.variant.text}` : (b.name?.text ?? '');

export function findScreen(analysis: Analysis, name: string, variant?: string) {
  return screens(analysis).find(
    (s) => s.block.name!.text === name && s.block.variant?.text === variant,
  )?.block;
}

/** The screen itself and, for a variant, the base it extends. */
export function screenFamily(
  analysis: Analysis,
  screen: ast.Block,
): ast.Block[] {
  const base =
    screen.variant && screen.base?.name
      ? findScreen(analysis, screen.base.name.text)
      : undefined;
  return base && base !== screen ? [screen, base] : [screen];
}

export const stateBlocks = (family: ast.Block[]) =>
  family.flatMap((s) =>
    blocksOf(s).filter((b) => b.kind === 'state' && b.name),
  );

export function idOf(b: ast.Block): string | undefined {
  const v = propertyNamed(b, 'id')?.value;
  return v && 'value' in v ? v.value : undefined;
}

/** The element on a screen that declares `id: <id>`. */
export function elementWithId(
  family: ast.Block[],
  id: string,
): ast.Block | undefined {
  const find = (b: ast.Block): ast.Block | undefined => {
    if (b.kind === 'element' && idOf(b) === id) return b;
    for (const child of blocksOf(b)) {
      const hit = find(child);
      if (hit) return hit;
    }
    return undefined;
  };
  for (const s of family) {
    const hit = find(s);
    if (hit) return hit;
  }
  return undefined;
}
