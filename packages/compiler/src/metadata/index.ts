export { loadRegistries } from './registries.js';
export type { Registries } from './registries.js';
import type { Registries } from './registries.js';
import { PRIMITIVES, UNIVERSAL_PROPS } from '../ir/schema.js';
import type { Component, LiteralValue } from '../ir/schema.js';
import { tokenCategories } from '../tokens/index.js';
import type { ResolvedToken } from '../tokens/values.js';

export { tokenCategories };

/** Public design-system metadata: what the compiler itself checks against (spec sections 4-5). */

export interface PrimitiveProp {
  /** DS type name; undefined for a component reference (`List.empty`). */
  type: string | undefined;
  default?: string;
}

const box: Record<string, PrimitiveProp> = {
  gap: { type: 'Spacing' },
  padding: { type: 'Spacing' },
  align: { type: 'Align' },
  justify: { type: 'Justify' },
  width: { type: 'Sizing', default: 'hug' },
  height: { type: 'Sizing', default: 'hug' },
  scroll: { type: 'Scroll', default: 'none' },
  snap: { type: 'Bool', default: 'false' },
};

export const primitiveProps: Readonly<
  Record<string, Readonly<Record<string, PrimitiveProp>>>
> = {
  Stack: box,
  Row: box,
  List: {
    divider: { type: 'Bool' },
    overflow: { type: 'Overflow' },
    empty: { type: undefined },
    gap: box.gap!,
    padding: box.padding!,
    width: box.width!,
    height: box.height!,
    scroll: box.scroll!,
    snap: box.snap!,
  },
  Space: { size: { type: 'Spacing' } },
};

/** The IR schema owns the name lists; `primitiveProps` must cover exactly these (tested). */
export const primitiveNames: ReadonlySet<string> = new Set(PRIMITIVES);

/** `width` and `height` are accepted on every element except `Space`. */
export const universalProps: Readonly<Record<string, PrimitiveProp>> =
  Object.fromEntries(UNIVERSAL_PROPS.map((n) => [n, box[n]!]));

/** Primitives that take children (`Space` does not); components need a slot. */
export const primitiveAcceptsChildren = (name: string) => name !== 'Space';
/** `List` and `Space` take no `on tap` / `on longpress`. */
export const primitiveAcceptsInteractions = (name: string) =>
  name !== 'List' && name !== 'Space';

/** Enum types the language itself defines. */
export const builtinEnums: Readonly<Record<string, readonly string[]>> = {
  Align: ['start', 'center', 'end', 'stretch'],
  Justify: ['start', 'center', 'end', 'between'],
  Scroll: ['none', 'horizontal', 'vertical'],
  Overflow: ['scroll', 'clip'],
};

/** Declared values when available, otherwise built-ins and DS defaults/variants. */
export function enumValues(
  type: string,
  components: Component[],
  registries?: Registries,
): string[] {
  if (registries?.enums && Object.hasOwn(registries.enums, type))
    return registries.enums[type]!;
  const out = new Set(builtinEnums[type] ?? []);
  const take = (v: LiteralValue | null | undefined) => {
    if (v?.kind === 'enum' && v.type === type) out.add(v.value);
    if (v?.kind === 'list') v.items.forEach(take);
  };
  for (const c of components) {
    for (const p of c.props) take(p.default);
    for (const v of c.variants)
      for (const { value } of Object.values(v.values)) take(value);
  }
  return [...out];
}

/** A component-reference value must name exactly the declared component (variants are free). */
export const componentRefAccepts = (expected: string, actual: string) =>
  expected === actual;

/** A typed slot (`Slot<IconButton>`) takes that component and its variants; an untyped one takes anything. */
export const slotAccepts = (
  accepts: string | null | undefined,
  child: string,
) => !accepts || child === accepts;

export interface TokenIndex {
  /** Tokens a bare name resolves to for a DS type; exactly one means it compiles. */
  matches(typeName: string, leaf: string): ResolvedToken[];
  /** Names that resolve to exactly one token of the type, as written in a `.dac` file. */
  leaves(typeName: string): string[];
}

/** The compiler's resolution rule: category, DTCG type and leaf name; ambiguous leaves are errors. */
export function tokenIndex(tokens: readonly ResolvedToken[]): TokenIndex {
  const byLeaf = new Map<string, ResolvedToken[]>();
  for (const token of tokens) {
    const key = `${token.path.split('.')[0]}:${token.type}:${token.path.split('.').at(-1)}`;
    byLeaf.set(key, [...(byLeaf.get(key) ?? []), token]);
  }
  return {
    matches(typeName, leaf) {
      const spec = tokenSpec(typeName);
      return spec
        ? (byLeaf.get(`${spec.category}:${spec.type}:${leaf}`) ?? [])
        : [];
    },
    leaves(typeName) {
      const spec = tokenSpec(typeName);
      if (!spec) return [];
      const prefix = `${spec.category}:${spec.type}:`;
      return [...byLeaf]
        .filter(([key, list]) => key.startsWith(prefix) && list.length === 1)
        .map(([key]) => key.slice(prefix.length));
    },
  };
}

const tokenSpec = (typeName: string) => tokenCategories[typeName];

/** Unique closest spelling, with adjacent transpositions counting as one edit. */
export function closestName(
  input: string,
  candidates: Iterable<string>,
): string | undefined {
  const a = [...input.toLowerCase()];
  // Short names allow one edit, longer ones up to two.
  let best = Math.min(2, Math.max(1, Math.floor(a.length / 3))) + 1;
  let result: string | undefined;
  for (const candidate of new Set(candidates)) {
    const b = [...candidate.toLowerCase()];
    if (Math.abs(a.length - b.length) > 2) continue;
    // In a name under four letters one swapped letter is a different word (`go`, `to`).
    if (
      a.length < 4 &&
      a.length === b.length &&
      a.filter((c, i) => c !== b[i]).length === 1
    )
      continue;
    const limit = a.length + b.length;
    const d = Array.from({ length: a.length + 2 }, () =>
      Array<number>(b.length + 2).fill(limit),
    );
    for (let i = 0; i <= a.length; i++) d[i + 1]![1] = i;
    for (let j = 0; j <= b.length; j++) d[1]![j + 1] = j;
    const last = new Map<string, number>();
    for (let i = 1; i <= a.length; i++) {
      let matched = 0;
      for (let j = 1; j <= b.length; j++) {
        const previousRow = last.get(b[j - 1]!) ?? 0;
        const previousColumn = matched;
        const cost = Number(a[i - 1] !== b[j - 1]);
        if (!cost) matched = j;
        d[i + 1]![j + 1] = Math.min(
          d[i]![j]! + cost,
          d[i + 1]![j]! + 1,
          d[i]![j + 1]! + 1,
          d[previousRow]![previousColumn]! +
            (i - previousRow - 1) +
            1 +
            (j - previousColumn - 1),
        );
      }
      last.set(a[i - 1]!, i);
    }
    const distance = d[a.length + 1]![b.length + 1]!;
    if (distance < best) {
      best = distance;
      result = candidate;
    } else if (distance === best) result = undefined;
  }
  return result;
}
