import type { ast, ir } from '@dac/compiler';
import type { Hover } from 'vscode-languageserver';

import { entryAt } from './analysis.js';
import type { Analysis } from './analysis.js';
import { allSpecs, isPrimitive, literalText, propSpecs } from './catalog.js';
import type { PropSpec } from './catalog.js';
import {
  blocksOf,
  elementWithId,
  findScreen,
  locate,
  propertiesOf,
  screenFamily,
  screenName,
  screens,
  stateBlocks,
} from './cursor.js';
import type { Pos } from './cursor.js';

const md = (...parts: (string | undefined)[]): Hover => ({
  contents: { kind: 'markdown', value: parts.filter(Boolean).join('\n\n') },
});
const code = (s: string) => `\`${s}\``;
const list = (items: string[]) => items.map((i) => `- ${i}`).join('\n');
const names = (items: string[]) => items.map(code).join(', ');

const primitiveSummary: Record<string, string> = {
  Stack: 'Layout primitive: children top to bottom (auto layout, vertical).',
  Row: 'Layout primitive: children left to right (auto layout, horizontal).',
  List: 'Layout primitive: a vertical run of explicit rows. Not iterated.',
  Space: 'Layout primitive: fixed empty space. No children.',
};

function valueText(v: ast.Value): string {
  switch (v.kind) {
    case 'list':
      return `[${v.items.map(valueText).join(', ')}]`;
    case 'reference':
      return `${v.name?.text ?? ''}${v.variant ? `.${v.variant.text}` : ''}`;
    default:
      return v.text;
  }
}

const hex2 = (n: number) =>
  Math.round(Math.min(1, Math.max(0, n)) * 255)
    .toString(16)
    .padStart(2, '0');

type Resolved = NonNullable<ir.Project['tokens']>[number]['values']['light'];

export function resolvedValueText(v: Resolved): string {
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.join(', ');
  if ('components' in v) {
    if (v.hex && v.alpha === undefined) return v.hex;
    const parts = v.components.map((c) => (c === 'none' ? 0 : c));
    if (v.colorSpace === 'srgb' && !v.hex)
      return `#${parts.map(hex2).join('')}${v.alpha === undefined ? '' : hex2(v.alpha)}`;
    return `${v.hex ?? `${v.colorSpace}(${parts.join(' ')})`}${v.alpha === undefined ? '' : ` @ ${v.alpha}`}`;
  }
  if ('fontSize' in v) {
    const family = Array.isArray(v.fontFamily)
      ? v.fontFamily.join(', ')
      : v.fontFamily;
    return `${family} ${v.fontSize.value}${v.fontSize.unit}/${v.lineHeight}, weight ${v.fontWeight}`;
  }
  return `${v.value}${v.unit}`;
}

export function hover(
  analysis: Analysis,
  file: string,
  pos: Pos,
): Hover | null {
  const catalog = analysis.catalog;
  const tree = analysis.files.get(file)?.ast;
  const hit = locate(tree, pos);

  const component = (name: string): Hover | null => {
    if (isPrimitive(name)) {
      return md(
        `**${name}** · layout primitive`,
        primitiveSummary[name],
        list(
          allSpecs(name, catalog).map(
            (s) =>
              `${code(s.name)}: ${s.type}${s.default ? ` = ${code(s.default)}` : ''}`,
          ),
        ),
      );
    }
    const c = catalog?.components.get(name);
    if (!c) return null;
    const mapped = catalog?.figma?.components[name]?.key;
    return md(
      `**${c.name}** · ${c.native ? 'native' : 'composed'} component${c.extends ? ` extending ${code(c.extends)}` : ''}`,
      c.props.filter((p) => p.name !== 'children').length
        ? 'Props\n' +
            list(
              propSpecs(name, catalog).map(
                (s) =>
                  `${code(s.name)}: ${s.type}${s.default ? ` = ${code(s.default)}` : ''}`,
              ),
            )
        : 'No props.',
      c.variants.length
        ? `Variants: ${names(c.variants.map((v) => v.name))}`
        : undefined,
      c.slot
        ? `Slot: accepts ${c.slot.accepts ? code(c.slot.accepts) : 'any element'}`
        : 'No slot: takes no children.',
      c.native
        ? mapped
          ? `Figma: mapped to ${code(mapped)}`
          : 'Figma: not mapped'
        : 'Figma: composed in dac, no library component',
    );
  };

  const variant = (name: string, v: string): Hover | null => {
    const c = catalog?.components.get(name);
    const d = c?.variants.find((x) => x.name === v);
    if (!c || !d) return null;
    const values = Object.entries(d.values);
    return md(
      `**${name}.${v}** · variant of ${code(name)}`,
      values.length
        ? list(
            values.map(([k, x]) => `${code(k)}: ${code(literalText(x.value))}`),
          )
        : 'Sets no values.',
      d.inheritedFrom ? `Inherited from ${code(d.inheritedFrom)}.` : undefined,
    );
  };

  const token = (path: string): Hover | null => {
    const t = catalog?.tokens.get(path);
    if (!t) return null;
    const light = resolvedValueText(t.values.light);
    const dark = resolvedValueText(t.values.dark);
    return md(
      `**${path}** · ${t.type} token`,
      light === dark
        ? `Light and dark: ${code(light)}`
        : `Light: ${code(light)}\n\nDark: ${code(dark)}`,
    );
  };

  const profile = (name: string): Hover | null => {
    const p = catalog?.project.profiles.find((x) => x.name === name);
    if (!p) return null;
    const insets = Object.entries(p.safeArea).filter(([, n]) => n > 0);
    return md(
      `**${p.name}** · ${p.platform} profile`,
      list([
        `Viewport: ${p.viewport.width}×${p.viewport.height}`,
        `Density: ${p.density}`,
        `Safe area: ${insets.length ? insets.map(([k, n]) => `${k} ${n}`).join(', ') : 'none'}`,
      ]),
    );
  };

  const screen = (name: string, v?: string): Hover | null => {
    const s = findScreen(analysis, name, v);
    if (!s) return null;
    const family = screenFamily(analysis, s);
    const targets = family
      .flatMap((b) => propertiesOf(b).filter((p) => p.name.text === 'targets'))
      .flatMap((p) => (p.value?.kind === 'list' ? p.value.items : []))
      .map(valueText);
    const states = [...new Set(stateBlocks(family).map((b) => b.name!.text))];
    const variants = screens(analysis)
      .filter((x) => x.block.name!.text === name && x.block.variant)
      .map((x) => screenName(x.block));
    return md(
      `**${screenName(s)}** · screen`,
      list([
        `Targets: ${targets.length ? names([...new Set(targets)]) : 'none'}`,
        `States: ${states.length ? names(states) : 'none'}`,
        ...(!v && variants.length ? [`Variants: ${names(variants)}`] : []),
      ]),
    );
  };

  const state = (top: ast.Block | undefined, name: string): Hover | null => {
    if (name === 'default')
      return md('**default** · state', 'The screen as written.');
    if (!top || top.kind !== 'screen') return null;
    const family = screenFamily(analysis, top);
    const block = stateBlocks(family).find((b) => b.name!.text === name);
    if (!block) return null;
    const ids = blocksOf(block).map((g) => g.name?.text ?? '');
    return md(
      `**${name}** · state of ${code(screenName(top))}`,
      ids.length ? `Overrides: ${names(ids)}` : 'Overrides nothing.',
      family.length > 1 && !blocksOf(top).includes(block)
        ? `Inherited from ${code(screenName(family[1]!))}.`
        : undefined,
    );
  };

  const id = (top: ast.Block | undefined, name: string): Hover | null => {
    if (!top || top.kind !== 'screen') return null;
    const family = screenFamily(analysis, top);
    const element = elementWithId(family, name);
    if (!element) return null;
    const overriding = stateBlocks(family)
      .filter((s) => blocksOf(s).some((g) => g.name?.text === name))
      .map((s) => s.name!.text);
    return md(
      `**${name}** · element id on ${code(screenName(top))}`,
      `Marks ${code(element.name?.text ?? '')}${element.variant ? `.${element.variant.text}` : ''}.`,
      overriding.length
        ? `Overridden in states: ${names(overriding)}`
        : 'Not overridden by any state.',
    );
  };

  const prop = (
    owner: ast.Block,
    chain: ast.Block[],
    p: ast.Property,
  ): Hover | null => {
    const holder = componentOf(analysis, owner, chain);
    if (!holder) return null;
    const spec: PropSpec | undefined = allSpecs(holder, catalog).find(
      (s) => s.name === p.name.text,
    );
    if (!spec) return null;
    return md(
      `**${spec.name}** · ${spec.type}${spec.default ? ` · default ${code(spec.default)}` : ''}`,
      p.value ? `Current value: ${code(valueText(p.value))}` : undefined,
      spec.name === 'id'
        ? 'Names this element so states can override it.'
        : `Property of ${code(holder)}${spec.inheritedFrom ? `, inherited from ${code(spec.inheritedFrom)}` : ''}.`,
    );
  };

  if (!hit) {
    const entry = entryAt(analysis, file, pos);
    return entry?.kind === 'token' ? token(entry.name) : null;
  }
  const top = hit.chain[0];
  switch (hit.kind) {
    case 'block': {
      const { block, part } = hit;
      const n = block.name?.text ?? '';
      switch (block.kind) {
        case 'element':
        case 'component':
          return part === 'variant'
            ? variant(n, block.variant!.text)
            : component(n);
        case 'screen':
          return screen(n, block.variant?.text);
        case 'profile':
          return profile(n);
        case 'state':
          return state(top, n);
        case 'group':
          return id(top, n);
        case 'variant': {
          const c = hit.chain.find((b) => b.kind === 'component');
          return c?.name ? variant(c.name.text, n) : null;
        }
        default:
          return null;
      }
    }
    case 'base': {
      const n = hit.ref.name?.text ?? '';
      if (hit.block.kind === 'screen')
        return screen(
          n,
          hit.part === 'variant' ? hit.ref.variant?.text : undefined,
        );
      return component(n);
    }
    case 'property':
      return prop(hit.owner, hit.chain, hit.prop);
    case 'value': {
      const v = hit.value;
      if (v.kind === 'profileName') return profile(v.value);
      if (hit.prop.name.text === 'id' && v.kind === 'name')
        return id(top, v.value);
      if (v.kind === 'reference' && v.name) {
        const inVariant =
          v.variant && pos.character + 1 > v.name.range.end.column;
        return inVariant
          ? variant(v.name.text, v.variant!.text)
          : component(v.name.text);
      }
      if (v.kind === 'name') {
        const entry = entryAt(analysis, file, pos);
        if (entry?.kind === 'token') return token(entry.name);
        const holder = componentOf(analysis, hit.owner, hit.chain);
        const spec = holder
          ? allSpecs(holder, catalog).find((s) => s.name === hit.prop.name.text)
          : undefined;
        const shape = spec?.shape.k === 'list' ? spec.shape.of : spec?.shape;
        // The index has no token uses while the file has errors; resolve by category.
        if (shape?.k === 'token') {
          const found = [...(catalog?.tokens.keys() ?? [])].filter(
            (path) =>
              path.startsWith(`${shape.category}.`) &&
              path.split('.').at(-1) === v.value,
          );
          if (found.length === 1) return token(found[0]!);
        }
        if (shape?.k === 'enum' && shape.values.includes(v.value))
          return md(`**${v.value}** · ${code(shape.type)} value`);
      }
      return null;
    }
    case 'action': {
      const t = hit.action.target;
      if (hit.part === 'state' && t)
        return state(top, 'text' in t ? t.text : '');
      if (hit.part === 'presentation')
        return md(
          `**${hit.action.presentation?.text}** · presentation`,
          hit.action.presentation?.text === 'sheet'
            ? 'Shows the screen as a bottom sheet over the current one.'
            : 'Shows the screen as a modal over the current one.',
        );
      if (t && 'kind' in t && t.name)
        return screen(
          t.name.text,
          hit.part === 'variant' ? t.variant?.text : undefined,
        );
      return null;
    }
  }
}

/** The component (or primitive) whose properties a block's lines set. */
export function componentOf(
  analysis: Analysis,
  owner: ast.Block,
  chain: ast.Block[],
): string | undefined {
  if (owner.kind === 'element') return owner.name?.text;
  if (owner.kind === 'variant')
    return chain.find((b) => b.kind === 'component')?.name?.text;
  if (owner.kind === 'group') {
    const top = chain[0];
    if (!top || top.kind !== 'screen' || !owner.name) return undefined;
    return elementWithId(screenFamily(analysis, top), owner.name.text)?.name
      ?.text;
  }
  return undefined;
}
