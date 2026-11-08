import { actualFidelity } from './actual-fidelity.js';
import type { FidelityReport } from './fidelity.js';
import type { ir } from '@dac/compiler';
import type { Bundle } from './index.js';
import {
  prepareLibrary,
  type LibraryApi,
  type InstanceFactory,
} from './library.js';

export type FrameApi = Pick<
  PluginAPI,
  'createFrame' | 'createText' | 'variables'
>;
export interface BuildReport {
  fidelity: FidelityReport;
  frames: FrameNode[];
  bound: string[];
  warnings: string[];
  instances: number;
  placeholders: number;
  fallbacks: { id: string; file: string; line: number; reason: string }[];
}
const keyword = (v: ir.Value | undefined) =>
  v?.kind === 'enum' ? v.value : undefined;
const font: FontName = { family: 'Inter', style: 'Regular' };
export const placeholderFont = font;

// All document mutations go through the supplied API; no global Figma state.
export interface FrameJob {
  name: string;
  profile: ir.Profile;
  elements: ir.Element[];
  x?: number;
  y?: number;
  data?: Record<string, string>;
  existing?: FrameNode;
  presentation?: 'sheet' | 'modal' | undefined;
}

export const pageRight = (page: Pick<PageNode, 'children'>) =>
  page.children.reduce(
    (right, node) => Math.max(right, (node.x ?? 0) + node.width + 80),
    0,
  );

export function presentationOf(
  project: ir.Project,
  name: string,
): 'sheet' | 'modal' | undefined {
  const found = new Set<string>();
  const walk = (elements: ir.Element[]) => {
    for (const el of elements) {
      for (const { action } of el.interactions)
        if (action.kind === 'go' && action.screen === name)
          found.add(action.presentation);
      walk(el.children);
    }
  };
  for (const screen of project.screens) {
    walk(screen.elements);
    for (const state of screen.states)
      walk(state.effects.map((effect) => effect.element));
  }
  const only = [...found][0];
  return found.size === 1 && (only === 'sheet' || only === 'modal')
    ? only
    : undefined;
}

export function buildFrameJobs(
  api: FrameApi,
  page: Pick<PageNode, 'appendChild' | 'children'>,
  bundle: Bundle,
  jobs: FrameJob[],
  variables: Variable[] = [],
  instanceFor?: InstanceFactory,
): BuildReport {
  const report: BuildReport = {
    fidelity: actualFidelity(bundle, []),
    frames: [],
    bound: [],
    warnings: [],
    instances: 0,
    placeholders: 0,
    fallbacks: [],
  };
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
  const identify = (node: FrameNode | InstanceNode, el: ir.Element) => {
    node.name = `${el.type}${el.variant ? `.${el.variant}` : ''} · ${el.id}`;
    node.setPluginData('dacId', el.id);
    node.setPluginData('dacComponent', el.type);
    node.setPluginData('dacVariant', el.variant ?? '');
  };
  const size = (node: FrameNode | InstanceNode, el: ir.Element) => {
    for (const dim of ['width', 'height'] as const) {
      const value = el.props[dim]?.value;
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
  };
  const element = (
    el: ir.Element,
    parent: FrameNode,
    parentHorizontal: boolean,
  ): FrameNode | InstanceNode => {
    let fallback: string | undefined;
    if (el.kind === 'native') {
      try {
        if (!instanceFor) throw new Error('Library imports unavailable');
        const instance = instanceFor(el);
        created.push(instance);
        try {
          parent.appendChild(instance);
          identify(instance, el);
          if (!el.props.width && parent.layoutMode === 'VERTICAL')
            instance.layoutSizingHorizontal = 'FILL';
          size(instance, el);
          if (el.children.length) {
            const name = bundle.figmaMapping?.components[el.type]?.slot;
            if (!name)
              throw new Error(
                'Native slot children have no placement in the mapping',
              );
            const find = () => {
              const matches = instance.findAll((node) => node.name === name);
              if (matches.length !== 1)
                throw new Error(
                  `Cannot resolve unique slot layer ${name}: found ${matches.length} matches`,
                );
              const node = matches[0]!;
              if (node.type !== 'FRAME' && String(node.type) !== 'SLOT')
                throw new Error(
                  `Slot layer ${name} has wrong type ${node.type}`,
                );
              return node as FrameNode;
            };
            const slot = find();
            if (String(slot.type) !== 'SLOT')
              throw new Error(
                `slot layer ${name} is a frame, not an editable slot; make it a Figma slot in the library`,
              );
            const defaults = [...slot.children];
            const staging = createFrame();
            staging.layoutMode = slot.layoutMode;
            const saved = {
              instances: report.instances,
              placeholders: report.placeholders,
              fallbacks: report.fallbacks.length,
              warnings: report.warnings.length,
              bound: new Set(bound),
            };
            const start = created.length;
            try {
              for (const child of el.children)
                element(child, staging, slot.layoutMode === 'HORIZONTAL');
              for (const child of [...staging.children])
                slot.appendChild(child);
              for (const child of defaults) child.remove();
            } catch (error) {
              for (const node of created.slice(start).reverse())
                if (!node.removed) node.remove();
              report.instances = saved.instances;
              report.placeholders = saved.placeholders;
              report.fallbacks.length = saved.fallbacks;
              report.warnings.length = saved.warnings;
              bound.clear();
              saved.bound.forEach((name) => bound.add(name));
              throw new Error(
                `Slot ${name} placement failed: ${error instanceof Error ? error.message : String(error)}`,
              );
            } finally {
              staging.remove();
            }
          }
        } catch (error) {
          if (!instance.removed) instance.remove();
          throw error;
        }
        report.instances++;
        const mapped = bundle.figmaMapping?.components[el.type]?.props ?? {};
        const omitted = Object.keys(el.props).filter(
          (name) =>
            el.props[name]!.value.kind !== 'none' &&
            !mapped[name] &&
            !['width', 'height', 'children'].includes(name),
        );
        if (omitted.length)
          warn(
            `${el.span.file}:${el.span.start.line}: ${el.type} props without Figma mappings: ${omitted.join(', ')}`,
          );
        return instance;
      } catch (error) {
        fallback = error instanceof Error ? error.message : String(error);
        report.placeholders++;
        report.fallbacks.push({
          id: el.id,
          file: el.span.file,
          line: el.span.start.line,
          reason: fallback,
        });
      }
    }
    const node = createFrame();
    parent.appendChild(node);
    identify(node, el);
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
      node.setPluginData('dacStatus', 'unmapped');
      node.setPluginData(
        'dacFallback',
        fallback ?? 'Library imports unavailable',
      );
      text(node, `${el.type}${el.variant ? `.${el.variant}` : ''} · unmapped`);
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
    size(node, el);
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
  try {
    for (const job of jobs) {
      const { profile } = job;
      const configure = (frame: FrameNode) => {
        frame.name = job.name;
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
        if (job.presentation) {
          frame.fills = [];
          frame.paddingTop = 0;
          frame.paddingBottom = 0;
          frame.paddingLeft = 0;
          frame.paddingRight = 0;
          frame.layoutSizingVertical = 'HUG';
          if (job.presentation === 'modal')
            frame.layoutSizingHorizontal = 'HUG';
        }
      };
      // An existing frame keeps its node and position; contents swap in only after the new tree built.
      const frame = job.existing ?? createFrame();
      const target = job.existing ? createFrame() : frame;
      if (!job.existing) page.appendChild(frame);
      configure(target);
      for (const el of job.elements) element(el, target, false);
      if (job.existing) {
        for (const child of [...frame.children]) child.remove();
        for (const child of [...target.children]) frame.appendChild(child);
        target.remove();
        configure(frame);
      } else {
        if (job.x !== undefined) frame.x = job.x;
        if (job.y !== undefined) frame.y = job.y;
      }
      for (const [key, value] of Object.entries(job.data ?? {}))
        frame.setPluginData(key, value);
      report.frames.push(frame);
    }
  } catch (error) {
    for (const node of created.reverse()) if (!node.removed) node.remove();
    throw error;
  }
  report.fidelity = actualFidelity(
    bundle,
    jobs.map((job, i) => ({
      frame: report.frames[i]!,
      tree: {
        screen: job.data?.dacScreen ?? job.name.split(' · ')[0]!,
        profile: job.profile.name,
        state: job.data?.dacState ?? 'default',
        elements: job.elements,
      },
    })),
  );
  report.bound = [...bound].sort();
  return report;
}

export function buildFrames(
  api: FrameApi,
  page: Pick<PageNode, 'appendChild' | 'children'>,
  bundle: Bundle,
  screens: string[],
  variables: Variable[] = [],
  instanceFor?: InstanceFactory,
): BuildReport {
  const jobs: FrameJob[] = [];
  let x = pageRight(page);
  for (const screen of bundle.ir.screens.filter((s) =>
    screens.includes(s.name),
  ))
    for (const profile of bundle.ir.profiles.filter(
      (p) =>
        bundle.profiles.includes(p.name) && screen.targets.includes(p.name),
    )) {
      jobs.push({
        name: `${screen.name} · ${profile.name}`,
        profile,
        elements: screen.elements,
        presentation: presentationOf(bundle.ir, screen.name),
        x,
      });
      x += profile.viewport.width + 80;
    }
  return buildFrameJobs(api, page, bundle, jobs, variables, instanceFor);
}

export async function buildLibraryFrames(
  api: FrameApi & LibraryApi,
  page: Pick<PageNode, 'appendChild' | 'children'>,
  bundle: Bundle,
  screens: string[],
  variables: Variable[] = [],
): Promise<BuildReport> {
  const elements = bundle.ir.screens
    .filter(
      (s) =>
        screens.includes(s.name) &&
        s.targets.some((p) => bundle.profiles.includes(p)),
    )
    .flatMap((s) => s.elements);
  const instanceFor = await prepareLibrary(api, bundle, elements);
  return buildFrames(api, page, bundle, screens, variables, instanceFor);
}
