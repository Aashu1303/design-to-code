import type { ir } from '@dac/compiler';
import type { Bundle } from './index.js';

export type FrameApi = Pick<
  PluginAPI,
  'createFrame' | 'createText' | 'variables'
>;
export interface BuildReport {
  frames: FrameNode[];
  bound: string[];
  warnings: string[];
}
const keyword = (v: ir.Value | undefined) =>
  v?.kind === 'enum' ? v.value : undefined;
const font: FontName = { family: 'Inter', style: 'Regular' };
export const placeholderFont = font;

// All document mutations go through the supplied API; no global Figma state.
export function buildFrames(
  api: FrameApi,
  page: Pick<PageNode, 'appendChild'>,
  bundle: Bundle,
  screens: string[],
  variables: Variable[] = [],
): BuildReport {
  const report: BuildReport = { frames: [], bound: [], warnings: [] };
  const created: SceneNode[] = [];
  const createFrame = () => {
    const node = api.createFrame();
    created.push(node);
    return node;
  };
  const bound = new Set<string>();
  const warn = (message: string) => {
    if (!report.warnings.includes(message)) report.warnings.push(message);
  };
  const token = (v: ir.Value | undefined) =>
    v?.kind === 'token'
      ? bundle.ir.tokens?.find((t) => t.path === `${v.category}.${v.name}`)
      : undefined;
  const variable = (
    v: ir.Value | undefined,
    type: VariableResolvedDataType,
  ) => {
    const path = v?.kind === 'token' ? `${v.category}.${v.name}` : undefined;
    return (
      path &&
      variables.find(
        (x) =>
          (x.name === path || x.name === path.replaceAll('.', '/')) &&
          x.resolvedType === type,
      )
    );
  };
  const numeric = (v: ir.Value | undefined) => {
    const t = token(v);
    const value = t?.values.light;
    if (typeof value === 'number') return value;
    if (value && typeof value === 'object' && 'unit' in value)
      return value.value * (value.unit === 'rem' ? 16 : 1);
    if (v?.kind === 'number') return v.value;
    if (v?.kind === 'token')
      warn(`Missing numeric token ${v.category}.${v.name}`);
    return 0;
  };
  const numberField = (
    node: FrameNode,
    field:
      | 'itemSpacing'
      | 'paddingTop'
      | 'paddingBottom'
      | 'paddingLeft'
      | 'paddingRight'
      | 'cornerRadius',
    v: ir.Value | undefined,
  ) => {
    if (!v) return;
    node[field] = Math.max(0, numeric(v));
    const found = variable(v, 'FLOAT');
    if (found) {
      node.setBoundVariable(field, found);
      bound.add(found.name);
    }
  };
  const color = (node: FrameNode, v: ir.Value) => {
    const value = token(v)?.values.light;
    let paint: SolidPaint | undefined;
    if (value && typeof value === 'object' && 'colorSpace' in value) {
      if (value.hex) {
        const n = parseInt(value.hex.slice(1), 16);
        paint = {
          type: 'SOLID',
          color: {
            r: (n >> 16) / 255,
            g: ((n >> 8) & 255) / 255,
            b: (n & 255) / 255,
          },
          opacity: value.alpha ?? 1,
        };
      } else if (value.colorSpace === 'srgb') {
        const [r, g, b] = value.components.map((x) =>
          typeof x === 'number' ? Math.max(0, Math.min(1, x)) : 0,
        );
        paint = {
          type: 'SOLID',
          color: { r: r!, g: g!, b: b! },
          opacity: value.alpha ?? 1,
        };
      } else if (!variable(v, 'COLOR'))
        warn(`Unsupported color space ${value.colorSpace}`);
    }
    const found = variable(v, 'COLOR');
    if (found) {
      paint = api.variables.setBoundVariableForPaint(
        paint ?? { type: 'SOLID', color: { r: 0, g: 0, b: 0 } },
        'color',
        found,
      );
      bound.add(found.name);
    }
    if (paint) node.fills = [paint];
  };
  const text = (parent: FrameNode, value: string) => {
    const node = api.createText();
    created.push(node);
    parent.appendChild(node);
    node.fontName = font;
    node.fontSize = 12;
    node.characters = value;
    node.textAutoResize = 'WIDTH_AND_HEIGHT';
  };
  const element = (
    el: ir.Element,
    parent: FrameNode,
    parentHorizontal: boolean,
  ): FrameNode => {
    const node = createFrame();
    parent.appendChild(node);
    node.name = `${el.type}${el.variant ? `.${el.variant}` : ''} · ${el.id}`;
    node.setPluginData('dacId', el.id);
    node.setPluginData('dacComponent', el.type);
    node.setPluginData('dacVariant', el.variant ?? '');
    node.fills = [];
    node.clipsContent = false;
    const p = (name: string) => el.props[name]?.value;
    if (el.type === 'Space' && el.kind === 'primitive') {
      node.resize(
        parentHorizontal ? Math.max(0.01, numeric(p('size'))) : 1,
        parentHorizontal ? 1 : Math.max(0.01, numeric(p('size'))),
      );
      node.layoutSizingHorizontal = 'FIXED';
      node.layoutSizingVertical = 'FIXED';
      const found = variable(p('size'), 'FLOAT');
      if (found) {
        node.setBoundVariable(parentHorizontal ? 'width' : 'height', found);
        bound.add(found.name);
      }
      return node;
    }
    const horizontal = el.kind === 'primitive' && el.type === 'Row';
    node.layoutMode = horizontal ? 'HORIZONTAL' : 'VERTICAL';
    node.layoutSizingHorizontal = 'HUG';
    node.layoutSizingVertical = 'HUG';
    const justify: Record<string, FrameNode['primaryAxisAlignItems']> = {
      start: 'MIN',
      center: 'CENTER',
      end: 'MAX',
      between: 'SPACE_BETWEEN',
    };
    const align: Record<string, FrameNode['counterAxisAlignItems']> = {
      start: 'MIN',
      center: 'CENTER',
      end: 'MAX',
      stretch: 'MIN',
    };
    node.primaryAxisAlignItems = justify[keyword(p('justify')) ?? 'start']!;
    node.counterAxisAlignItems = align[keyword(p('align')) ?? 'start']!;
    numberField(node, 'itemSpacing', p('gap'));
    for (const field of [
      'paddingTop',
      'paddingBottom',
      'paddingLeft',
      'paddingRight',
    ] as const)
      numberField(node, field, p('padding'));
    numberField(node, 'cornerRadius', p('radius'));
    const background = p('background');
    if (background?.kind === 'token') color(node, background);
    if (el.kind === 'native') {
      node.setPluginData('dacPlaceholder', 'true');
      text(node, `${el.type}${el.variant ? `.${el.variant}` : ''}`);
      for (const [name, prop] of Object.entries(el.props))
        if (prop.value.kind === 'string')
          text(node, `${name}: ${prop.value.value}`);
    }
    const children = [...el.children];
    if (
      el.type === 'List' &&
      !children.length &&
      p('empty')?.kind === 'component'
    ) {
      const empty = p('empty');
      if (empty?.kind === 'component') children.push(empty.element);
    }
    children.forEach((child, index) => {
      if (
        el.type === 'List' &&
        index > 0 &&
        p('divider')?.kind === 'bool' &&
        (p('divider') as { value: boolean }).value
      ) {
        const divider = createFrame();
        node.appendChild(divider);
        divider.name = 'Divider';
        divider.resize(1, 1);
        divider.layoutSizingHorizontal = 'FILL';
        divider.fills = [
          { type: 'SOLID', color: { r: 0, g: 0, b: 0 }, opacity: 0.12 },
        ];
        color(divider, { kind: 'token', category: 'color', name: 'border' });
      }
      element(child, node, horizontal);
    });
    for (const dim of ['width', 'height'] as const) {
      const value = p(dim);
      const field =
        dim === 'width' ? 'layoutSizingHorizontal' : 'layoutSizingVertical';
      if (keyword(value) === 'fill') node[field] = 'FILL';
      else if (value?.kind === 'token') {
        const other =
          dim === 'width' ? 'layoutSizingVertical' : 'layoutSizingHorizontal';
        const otherSizing = node[other];
        node[field] = 'FIXED';
        node.resize(
          dim === 'width' ? Math.max(0.01, numeric(value)) : node.width,
          dim === 'height' ? Math.max(0.01, numeric(value)) : node.height,
        );
        node[other] = otherSizing;
        const found = variable(value, 'FLOAT');
        if (found) {
          node.setBoundVariable(dim, found);
          bound.add(found.name);
        }
      }
    }
    const scroll = keyword(p('scroll'));
    const overflow = keyword(p('overflow'));
    if (
      scroll === 'horizontal' ||
      scroll === 'vertical' ||
      overflow === 'scroll'
    ) {
      node.clipsContent = true;
      node.overflowDirection =
        scroll === 'horizontal' ? 'HORIZONTAL' : 'VERTICAL';
      const axis =
        scroll === 'horizontal'
          ? 'layoutSizingHorizontal'
          : 'layoutSizingVertical';
      if (node[axis] === 'HUG')
        warn(
          `${el.id}: scroll axis hugs content; constrain its ${scroll === 'horizontal' ? 'width' : 'height'} to enable scrolling.`,
        );
    } else if (overflow === 'clip') node.clipsContent = true;
    if (p('snap')?.kind === 'bool' && (p('snap') as { value: boolean }).value)
      warn('Scroll snapping is not represented by Figma auto layout.');
    return node;
  };
  let x = 0;
  try {
    for (const screen of bundle.ir.screens.filter((s) =>
      screens.includes(s.name),
    )) {
      for (const profile of bundle.ir.profiles.filter(
        (p) =>
          bundle.profiles.includes(p.name) && screen.targets.includes(p.name),
      )) {
        const frame = createFrame();
        page.appendChild(frame);
        report.frames.push(frame);
        frame.name = `${screen.name} · ${profile.name}`;
        frame.layoutMode = 'VERTICAL';
        frame.resize(profile.viewport.width, profile.viewport.height);
        frame.layoutSizingHorizontal = 'FIXED';
        frame.layoutSizingVertical = 'FIXED';
        frame.clipsContent = true;
        frame.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
        color(frame, { kind: 'token', category: 'color', name: 'background' });
        frame.paddingTop = profile.safeArea.top;
        frame.paddingBottom = profile.safeArea.bottom;
        frame.paddingLeft = profile.safeArea.leading;
        frame.paddingRight = profile.safeArea.trailing;
        frame.x = x;
        x += profile.viewport.width + 80;
        for (const el of screen.elements) element(el, frame, false);
      }
    }
  } catch (error) {
    for (const node of created.reverse()) if (!node.removed) node.remove();
    throw error;
  }
  report.bound = [...bound].sort();
  return report;
}
