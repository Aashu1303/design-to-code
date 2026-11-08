import type { Element, Value } from '../ir/schema.js';
import { equal, semantic, type Change } from './model.js';
import { display } from './text.js';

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
function flatten(elements: Element[], converted: ReadonlySet<string>): Entry[] {
  const entries: Entry[] = [];
  function visit(nodes: Element[], parent: string | null, path: string) {
    nodes.forEach((element, order) => {
      const here = path ? `${path}/${label(element)}` : label(element);
      entries.push({ element, parent, order, path: here });
      if (converted.has(element.type)) {
        // Template descendants belong to the DS conversion; keep authored slots.
        const slots: Element[] = [];
        function collect(nodes: Element[]) {
          for (const child of nodes)
            if (
              child.id.startsWith(`${element.id}/children/`) ||
              pinned(child.id)
            )
              slots.push(child);
            else collect(child.children);
        }
        collect(element.children);
        visit(slots, element.id, here);
      } else visit(element.children, element.id, here);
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
  converted: ReadonlySet<string> = new Set(),
): Change[] {
  const left = flatten(before, converted),
    right = flatten(after, converted);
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
      elementId: (b ?? a)!.element.id,
      ...(a && b && a.element.id !== b.element.id
        ? { beforeElementId: a.element.id }
        : {}),
      path: (b ?? a)!.path + suffix,
      ...(a ? { before: semantic(old), beforeRange: a.element.span } : {}),
      ...(b ? { after: semantic(next), afterRange: b.element.span } : {}),
    });
  }
  const oldEntries = new Map(left.map((a) => [a.element.id, a]));
  const groups = new Map<string | null, Entry[]>();
  const reverse = new Map([...matches].map(([a, b]) => [b, a]));
  for (const b of right) {
    const a = reverse.get(b);
    if (!a || (a.parent === null ? null : mappedIds.get(a.parent)) !== b.parent)
      continue;
    const group = groups.get(b.parent) ?? [];
    group.push(b);
    groups.set(b.parent, group);
  }
  const kept = new Set<Entry>();
  const oldOrder = new Map(left.map((a, index) => [a, index]));
  // The longest increasing subsequence is the maximum set that can stay in place.
  for (const group of groups.values()) {
    const tails: number[] = [],
      previous = new Map<number, number>();
    group.forEach((b, index) => {
      const order = oldOrder.get(reverse.get(b)!)!;
      let lo = 0,
        hi = tails.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (oldOrder.get(reverse.get(group[tails[mid]!]!)!)! < order)
          lo = mid + 1;
        else hi = mid;
      }
      if (lo) previous.set(index, tails[lo - 1]!);
      tails[lo] = index;
    });
    let index = tails.at(-1);
    while (index !== undefined) {
      kept.add(group[index]!);
      index = previous.get(index);
    }
  }
  const explained = new Set<string>();
  for (const a of left) {
    const b = matches.get(a);
    if (
      b &&
      (a.element.type !== b.element.type ||
        a.element.variant !== b.element.variant ||
        (a.parent !== null && explained.has(a.parent)))
    )
      explained.add(a.element.id);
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
      !kept.has(b)
    )
      emit(
        'element-moved',
        a,
        b,
        {
          parent: a.parent,
          parentPath: a.parent ? oldEntries.get(a.parent)!.path : screen,
          order: a.order,
        },
        {
          parent: b.parent,
          parentPath: b.parent ? ids.get(b.parent)!.path : screen,
          parentChanged:
            (a.parent === null ? null : mappedIds.get(a.parent)) !== b.parent,
          order: b.order,
        },
      );
    if (x.type !== y.type) emit('component-swapped', a, b, x.type, y.type);
    if (x.type === y.type && x.variant !== y.variant)
      emit('variant-changed', a, b, x.variant, y.variant);
    for (const name of [
      ...new Set([...Object.keys(x.props), ...Object.keys(y.props)]),
    ].sort())
      if (name !== 'id' && !equal(x.props[name]?.value, y.props[name]?.value)) {
        const old = x.props[name],
          next = y.props[name];
        const none = (value: Value | undefined) =>
          !value || value.kind === 'none';
        if (none(old?.value) && none(next?.value)) continue;
        if (display(semantic(old?.value)) === display(semantic(next?.value)))
          continue;
        const authored = (prop: typeof old) =>
          prop?.from === 'instance' || prop?.from === 'override';
        if (explained.has(x.id) && !authored(old) && !authored(next)) continue;
        if (x.type !== y.type && (!old || !next)) continue;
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
    const interactionKey = (i: (typeof x.interactions)[number]) =>
      `${i.trigger}:${i.part ?? ''}`;
    const oldActions = new Map(
      x.interactions.map((i) => [interactionKey(i), i]),
    );
    const newActions = new Map(
      y.interactions.map((i) => [interactionKey(i), i]),
    );
    if ([...x.interactions, ...y.interactions].some((i) => i.part)) {
      for (const key of new Set([...oldActions.keys(), ...newActions.keys()])) {
        const old = oldActions.get(key),
          next = newActions.get(key);
        if (!equal(old, next))
          emit(
            'navigation-changed',
            a,
            b,
            old,
            next,
            `.on ${key.replace(':', ' ').trim()}`,
          );
      }
    } else if (!equal(x.interactions, y.interactions))
      emit('navigation-changed', a, b, x.interactions, y.interactions);
  }
  for (const b of right)
    if (!used.has(b)) emit('element-added', undefined, b, undefined, b.element);
  const afterOrder = new Map(right.map((b, i) => [b.element.id, i]));
  const beforeOrder = new Map(left.map((a, i) => [a.element.id, i]));
  const documentOrder = (change: Change) =>
    change.kind === 'element-removed'
      ? (beforeOrder.get(change.elementId!) ?? 0)
      : (afterOrder.get(change.elementId!) ??
        beforeOrder.get(change.elementId!) ??
        0);
  return changes.sort((a, b) => documentOrder(a) - documentOrder(b));
}
