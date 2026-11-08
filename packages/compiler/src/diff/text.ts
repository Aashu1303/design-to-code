import type { Change, Json } from './model.js';

export function display(value: Json | undefined): string {
  if (value === undefined || value === null) return 'none';
  if (Array.isArray(value)) return `[${value.map(display).join(', ')}]`;
  if (typeof value !== 'object') return String(value);
  switch (value.kind) {
    case 'none':
      return 'none';
    case 'string':
      return JSON.stringify(value.value);
    case 'asset':
      return `${value.assetKind} ${value.name}`;
    case 'token':
      return `token ${value.category}.${value.name}`;
    case 'component':
      return `${value.component}${value.variant ? `.${value.variant}` : ''}`;
    case 'list':
      return display(value.items);
    case 'ratio':
      return `${value.width}:${value.height}`;
    case 'size':
      return `${value.width}×${value.height}`;
    case 'enum':
    case 'number':
    case 'bool':
      return display(value.value);
  }
  if (typeof value.hex === 'string') return value.hex;
  if (
    value.colorSpace === 'srgb' &&
    Array.isArray(value.components) &&
    value.components.every((x) => typeof x === 'number')
  ) {
    const channels = [...value.components] as number[];
    if (typeof value.alpha === 'number' && value.alpha < 1)
      channels.push(value.alpha);
    return (
      '#' +
      channels
        .map((x) =>
          Math.round(Math.max(0, Math.min(1, x)) * 255)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
    );
  }
  if ('unit' in value) return `${display(value.value)}${value.unit}`;
  if ('value' in value) return display(value.value);
  return Object.entries(value)
    .map(([key, item]) => `${key}: ${display(item)}`)
    .join(', ');
}
function actions(value: Json | undefined): string {
  if (value === undefined || value === null) return 'none';
  const items = Array.isArray(value) ? value : [value];
  return (
    items
      .map((item) => {
        if (!item || typeof item !== 'object' || Array.isArray(item))
          return display(item);
        const action = item.action;
        if (!action || typeof action !== 'object' || Array.isArray(action))
          return display(item);
        return `${item.trigger}${item.part ? ` ${item.part}` : ''}: ${action.kind}${action.screen ? ` ${action.screen} as ${action.presentation}` : action.state ? ` ${action.state}` : ''}`;
      })
      .join(', ') || 'none'
  );
}
type Obj = { [key: string]: Json };
const obj = (v: Json | undefined): Obj =>
  v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const named = (v: Json | undefined): Map<string, Obj> =>
  new Map(
    (Array.isArray(v) ? v : []).map((x) => [String(obj(x).name), obj(x)]),
  );
const same = (a: Json | undefined, b: Json | undefined) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function typeName(t: Json | undefined): string {
  const x = obj(t);
  if (x.kind === 'ds') return String(x.name);
  if (x.kind === 'component') return String(x.component);
  if (x.kind === 'list') return `list of ${typeName(x.of)}`;
  return String(x.kind ?? 'unknown');
}

/** What changed inside a design-system component, one readable phrase each. */
export function componentDetails(change: Change): string[] {
  const a = obj(change.before),
    b = obj(change.after),
    name = change.path,
    out: string[] = [];
  const kind = (k: string) => (k === 'prop' ? 'prop' : 'variant');
  for (const [key, list] of [
    ['props', 'prop'],
    ['variants', 'variant'],
  ] as const) {
    const old = named(a[key]),
      next = named(b[key]);
    for (const [n, y] of next) {
      const x = old.get(n);
      if (!x) {
        out.push(
          `${name}: ${kind(list)} added ${n}${list === 'prop' ? ` (${typeName(y.type)}${y.default != null ? `, default ${display(y.default)}` : ''})` : ''}`,
        );
      } else if (list === 'prop') {
        if (!same(x.type, y.type))
          out.push(
            `${name}: prop ${n} type ${typeName(x.type)} → ${typeName(y.type)}`,
          );
        if (!same(x.default, y.default))
          out.push(
            `${name}: default ${n} ${display(x.default)} → ${display(y.default)}`,
          );
      } else {
        const xv = obj(x.values),
          yv = obj(y.values);
        for (const p of [...new Set([...Object.keys(xv), ...Object.keys(yv)])])
          if (!same(xv[p], yv[p]))
            out.push(
              `${name}: variant ${n} ${p} ${display(obj(xv[p]).value)} → ${display(obj(yv[p]).value)}`,
            );
      }
    }
    for (const n of old.keys())
      if (!next.has(n)) out.push(`${name}: ${kind(list)} removed ${n}`);
  }
  if (a.extends !== b.extends)
    out.push(`${name}: extends ${display(a.extends)} → ${display(b.extends)}`);
  if (a.native !== b.native)
    return [`${name} is now ${b.native ? 'a library component' : 'composed'}`];
  if (!same(a.slot, b.slot)) out.push(`${name}: slot changed`);
  if (!same(a.root, b.root)) out.push(`${name}: layout changed`);
  return out.length > 0 ? out : [`${name}: definition changed`];
}

export function formatDiffText(changes: Change[]): string {
  return changes
    .flatMap((c) => {
      if (c.kind === 'component-changed')
        return componentDetails(c).map((d) => `Design system: ${d}`);
      let description = `${c.kind.replaceAll('-', ' ')} ${c.path}`;
      if (c.kind === 'element-added' || c.kind === 'element-removed') {
        const split = c.path.lastIndexOf('/');
        description = `${c.kind === 'element-added' ? 'added' : 'removed'} ${c.path.slice(split + 1)}${split >= 0 ? ` in ${c.path.slice(0, split)}` : ''}`;
      }
      if (
        [
          'prop-changed',
          'variant-changed',
          'component-swapped',
          'token-changed',
          'screen-targets-changed',
        ].includes(c.kind)
      )
        description += ` (${display(c.before)} → ${display(c.after)})`;
      if (c.kind === 'token-added') description += ` (${display(c.after)})`;
      if (c.kind === 'token-removed') description += ` (${display(c.before)})`;
      if (c.kind === 'navigation-changed')
        description += ` (${actions(c.before)} → ${actions(c.after)})`;
      if (c.kind === 'element-moved') {
        const a = c.before,
          b = c.after;
        if (
          a &&
          b &&
          typeof a === 'object' &&
          typeof b === 'object' &&
          !Array.isArray(a) &&
          !Array.isArray(b)
        ) {
          description += !b.parentChanged
            ? ` (position ${Number(a.order) + 1} → ${Number(b.order) + 1})`
            : ` (from ${a.parentPath} to ${b.parentPath})`;
        }
      }
      if (c.inheritedFrom)
        description += ` (inherited from ${c.inheritedFrom})`;
      return [`${c.screen ?? 'Design system'}: ${description}`];
    })
    .join('\n');
}
