import type { Element, Value } from '../ir/schema.js';
import { equal, semantic, type Change } from './model.js';

type Entry = {
  element: Element;
  parent: string | null;
  order: number;
  path: string;
};
export function label(element: Element): string {
  for (const key of ['text', 'label', 'title', 'name']) {
    const value = element.props[key]?.value;
    if (value?.kind === 'string' && value.value)
      return `${element.type}[${value.value.replaceAll(/\s+/g, ' ').slice(0, 48)}]`;
  }
  const pin = element.id.match(/^[^:]+:([a-z][A-Za-z0-9-]*)$/)?.[1];
  return (
    element.type +
    (pin ? `[${pin}]` : element.variant ? `.${element.variant}` : '')
  );
}
function flatten(elements: Element[]): Entry[] {
  const entries: Entry[] = [];
  function visit(nodes: Element[], parent: string | null, path: string) {
    nodes.forEach((element, order) => {
      const here = path ? `${path}/${label(element)}` : label(element);
      entries.push({ element, parent, order, path: here });
      visit(element.children, element.id, here);
      function refs(value: Value, suffix: string) {
        if (value.kind === 'component')
          visit([value.element], element.id, `${here}#${suffix}`);
        if (value.kind === 'list')
          value.items.forEach((item, i) => refs(item, `${suffix}[${i + 1}]`));
      }
      for (const [name, prop] of Object.entries(element.props).sort(
        ([a], [b]) => a.localeCompare(b),
      ))
        refs(prop.value, name);
    });
  }
  visit(elements, null, '');
  return entries;
}
const pinned = (id: string) => /^[^:]+:[a-z][A-Za-z0-9-]*$/.test(id);
const signature = (e: Element) =>
  JSON.stringify(
    semantic({ type: e.type, variant: e.variant, props: e.props }),
  );

export function diffElements(
  before: Element[],
  after: Element[],
  screen: string,
): Change[] {
  const left = flatten(before),
    right = flatten(after);
  const matches = new Map<Entry, Entry>(),
    used = new Set<Entry>();
  const bind = (a: Entry, b: Entry) => {
    matches.set(a, b);
    used.add(b);
  };
  const ids = new Map(right.map((entry) => [entry.element.id, entry]));
  for (const a of left) {
    const b = ids.get(a.element.id);
    if (pinned(a.element.id) && b) bind(a, b);
  }
  const queues = new Map<string, Entry[]>();
  for (const b of right)
    if (!used.has(b) && !pinned(b.element.id)) {
      const key = signature(b.element);
      const queue = queues.get(key) ?? [];
      queue.push(b);
      queues.set(key, queue);
    }
  const cursors = new Map<string, number>();
  for (const a of left)
    if (!matches.has(a) && !pinned(a.element.id)) {
      const key = signature(a.element),
        index = cursors.get(key) ?? 0;
      const b = queues.get(key)?.[index];
      if (b) {
        bind(a, b);
        cursors.set(key, index + 1);
      }
    }
  for (const a of left)
    if (!matches.has(a) && !pinned(a.element.id)) {
      const b = ids.get(a.element.id);
      if (b && !used.has(b) && !pinned(b.element.id)) bind(a, b);
    }
  const mappedIds = new Map(
    [...matches].map(([a, b]) => [a.element.id, b.element.id]),
  );
  // A type swap changes an automatic id. Pair remaining siblings by position.
  const remaining = new Map<string | null, Entry[]>();
  for (const b of right)
    if (!used.has(b) && !pinned(b.element.id)) {
      const group = remaining.get(b.parent) ?? [];
      group.push(b);
      remaining.set(b.parent, group);
    }
  const positions = new Map<string | null, number>();
  for (const a of left)
    if (!matches.has(a) && !pinned(a.element.id)) {
      const parent = a.parent === null ? null : mappedIds.get(a.parent);
      if (parent === undefined) continue;
      const index = positions.get(parent) ?? 0;
      const b = remaining.get(parent)?.[index];
      if (b) {
        bind(a, b);
        mappedIds.set(a.element.id, b.element.id);
        positions.set(parent, index + 1);
      }
    }
  const changes: Change[] = [];
  function emit(
    kind: Change['kind'],
    a: Entry | undefined,
    b: Entry | undefined,
    old?: unknown,
    next?: unknown,
    suffix = '',
  ) {
    changes.push({
      kind,
      screen,
      path: (b ?? a)!.path + suffix,
      ...(a ? { before: semantic(old), beforeRange: a.element.span } : {}),
      ...(b ? { after: semantic(next), afterRange: b.element.span } : {}),
    });
  }
  // Compare relative ranks of surviving siblings, so insertions do not move every later node.
  const oldRanks = new Map<Entry, number>(),
    newRanks = new Map<Entry, number>();
  const oldCounts = new Map<string | null, number>(),
    newCounts = new Map<string | null, number>();
  const stationary = new Set(
    [...matches]
      .filter(
        ([a, b]) =>
          (a.parent === null ? null : mappedIds.get(a.parent)) === b.parent,
      )
      .map(([, b]) => b),
  );
  for (const a of left)
    if (stationary.has(matches.get(a)!)) {
      oldRanks.set(a, oldCounts.get(a.parent) ?? 0);
      oldCounts.set(a.parent, (oldCounts.get(a.parent) ?? 0) + 1);
    }
  for (const b of right)
    if (stationary.has(b)) {
      newRanks.set(b, newCounts.get(b.parent) ?? 0);
      newCounts.set(b.parent, (newCounts.get(b.parent) ?? 0) + 1);
    }
  for (const a of left) {
    const b = matches.get(a);
    if (!b) {
      emit('element-removed', a, undefined, a.element);
      continue;
    }
    const x = a.element,
      y = b.element;
    if (
      (a.parent === null ? null : mappedIds.get(a.parent)) !== b.parent ||
      oldRanks.get(a) !== newRanks.get(b)
    )
      emit(
        'element-moved',
        a,
        b,
        { parent: a.parent, order: a.order },
        { parent: b.parent, order: b.order },
      );
    if (x.type !== y.type || x.kind !== y.kind)
      emit('component-swapped', a, b, x.type, y.type);
    if (x.variant !== y.variant)
      emit('variant-changed', a, b, x.variant, y.variant);
    for (const name of [
      ...new Set([...Object.keys(x.props), ...Object.keys(y.props)]),
    ].sort())
      if (name !== 'id' && !equal(x.props[name]?.value, y.props[name]?.value)) {
        emit(
          'prop-changed',
          a,
          b,
          x.props[name]?.value,
          y.props[name]?.value,
          `.${name}`,
        );
        const change = changes.at(-1)!;
        if (x.props[name]) change.beforeRange = x.props[name].span;
        if (y.props[name]) change.afterRange = y.props[name].span;
      }
    if (!equal(x.interactions, y.interactions))
      emit('navigation-changed', a, b, x.interactions, y.interactions);
  }
  for (const b of right)
    if (!used.has(b)) emit('element-added', undefined, b, undefined, b.element);
  return changes;
}
