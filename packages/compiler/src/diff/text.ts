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
  if (!Array.isArray(value)) return 'none';
  return (
    value
      .map((item) => {
        if (!item || typeof item !== 'object' || Array.isArray(item))
          return display(item);
        const action = item.action;
        if (!action || typeof action !== 'object' || Array.isArray(action))
          return display(item);
        return `${item.trigger}: ${action.kind}${action.screen ? ` ${action.screen} as ${action.presentation}` : action.state ? ` ${action.state}` : ''}`;
      })
      .join(', ') || 'none'
  );
}
export function formatDiffText(changes: Change[]): string {
  return changes
    .map((c) => {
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
      return `${c.screen ?? 'Design system'}: ${description}`;
    })
    .join('\n');
}
