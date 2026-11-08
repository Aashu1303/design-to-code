import { FigmaMapping, compile } from '@dac/compiler';
import type { CompileFile, CompileResult, ir } from '@dac/compiler';

type Token = NonNullable<ir.Project['tokens']>[number];

function readMapping(files: CompileFile[]): FigmaMapping | undefined {
  const file = files.find((f) => /(^|\/)figma\.json$/.test(f.path));
  try {
    const parsed = FigmaMapping.safeParse(JSON.parse(file?.source ?? ''));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/** What the design system declares, taken from the IR of the last project that compiled. */
export interface Catalog {
  project: ir.Project;
  figma: FigmaMapping | undefined;
  components: Map<string, ir.Component>;
  tokens: Map<string, Token>;
}

export function makeCatalog(
  result: Pick<CompileResult, 'project' | 'figmaMapping'>,
): Catalog | undefined {
  const { project } = result;
  if (!project) return undefined;
  return {
    project,
    figma: result.figmaMapping,
    components: new Map(project.components.map((c) => [c.name, c])),
    tokens: new Map((project.tokens ?? []).map((t) => [t.path, t])),
  };
}

/**
 * A half-typed screen leaves the full compile without an IR. The design system
 * on its own still compiles, so keep offering it; failing that, the last good one.
 */
export function catalogOf(
  sources: CompileFile[],
  result: CompileResult,
  previous: Catalog | undefined,
): Catalog | undefined {
  const ds = sources.filter((s) => !s.path.startsWith('screens/'));
  const direct = makeCatalog(result) ?? makeCatalog(compile(ds));
  if (direct) return direct;
  // A native component without a Figma mapping entry (DAC052) fails the whole
  // compile; the components are still worth offering, with the mapping as it was.
  const unmapped = makeCatalog(
    compile(ds.filter((s) => !s.path.endsWith('figma.json'))),
  );
  return unmapped
    ? { ...unmapped, figma: readMapping(ds) ?? previous?.figma }
    : previous;
}

// The compiler keeps these tables private (lower/syntax.ts, tokens/index.ts).
export const tokenCategories: Record<
  string,
  { category: string; keywords: string[] }
> = {
  Spacing: { category: 'spacing', keywords: [] },
  Sizing: { category: 'size', keywords: ['fill', 'hug'] },
  Color: { category: 'color', keywords: [] },
  Colour: { category: 'color', keywords: [] },
  TextStyle: { category: 'type', keywords: [] },
  Radius: { category: 'radius', keywords: [] },
};

const builtinEnums: Record<string, string[]> = {
  Align: ['start', 'center', 'end', 'stretch'],
  Justify: ['start', 'center', 'end', 'between'],
  Scroll: ['none', 'horizontal', 'vertical'],
  Overflow: ['scroll', 'clip'],
};

export const primitiveNames = ['Stack', 'Row', 'List', 'Space'] as const;
const stackProps = {
  gap: 'Spacing',
  padding: 'Spacing',
  align: 'Align',
  justify: 'Justify',
  scroll: 'Scroll',
  snap: 'Bool',
};
const primitiveProps: Record<string, Record<string, string>> = {
  Stack: stackProps,
  Row: stackProps,
  List: {
    divider: 'Bool',
    overflow: 'Overflow',
    empty: 'Component',
    gap: 'Spacing',
    padding: 'Spacing',
    scroll: 'Scroll',
    snap: 'Bool',
  },
  Space: { size: 'Spacing' },
};
const primitiveDefaults: Record<string, string> = {
  width: 'hug',
  height: 'hug',
  scroll: 'none',
  snap: 'false',
};

export type Shape =
  | { k: 'token'; category: string; keywords: string[] }
  | { k: 'enum'; type: string; values: string[] }
  | { k: 'bool' }
  | { k: 'component'; component?: string }
  | { k: 'list'; of: Shape }
  /** Text, numbers, ratios, icons and images: the DS declares no names to offer. */
  | { k: 'free' };

export interface PropSpec {
  name: string;
  type: string;
  shape: Shape;
  default?: string;
  inheritedFrom?: string | null;
}

export const isPrimitive = (name: string) =>
  (primitiveNames as readonly string[]).includes(name);

/** Enum values are not declared anywhere yet (DS format, phase 2): collect the ones the DS uses. */
function enumValues(type: string, catalog: Catalog | undefined): string[] {
  const out = new Set(builtinEnums[type] ?? []);
  const take = (v: ir.LiteralValue | undefined) => {
    if (v?.kind === 'enum' && v.type === type) out.add(v.value);
    if (v?.kind === 'list') v.items.forEach(take);
  };
  for (const c of catalog?.components.values() ?? []) {
    for (const p of c.props) take(p.default ?? undefined);
    for (const v of c.variants)
      for (const { value } of Object.values(v.values)) take(value);
  }
  return [...out];
}

function shapeOfName(type: string, catalog: Catalog | undefined): Shape {
  const token = tokenCategories[type];
  if (token) return { k: 'token', ...token };
  if (type === 'Bool') return { k: 'bool' };
  if (type === 'Component') return { k: 'component' };
  return { k: 'enum', type, values: enumValues(type, catalog) };
}

function shapeOf(t: ir.PropType, catalog: Catalog | undefined): Shape {
  switch (t.kind) {
    case 'bool':
      return { k: 'bool' };
    case 'ds':
      return shapeOfName(t.name, catalog);
    case 'component':
      return { k: 'component', component: t.component };
    case 'list':
      return { k: 'list', of: shapeOf(t.of, catalog) };
    default:
      return { k: 'free' };
  }
}

export function typeText(t: ir.PropType): string {
  switch (t.kind) {
    case 'text':
      return 'Text';
    case 'number':
      return 'Number';
    case 'bool':
      return 'Bool';
    case 'ratio':
      return 'Ratio';
    case 'icon':
      return 'Icon';
    case 'image':
      return 'Image';
    case 'ds':
      return t.name;
    case 'component':
      return t.component;
    case 'list':
      return `${typeText(t.of)}[]`;
  }
}

export function literalText(v: ir.LiteralValue): string {
  switch (v.kind) {
    case 'string':
      return JSON.stringify(v.value);
    case 'number':
      return String(v.value);
    case 'ratio':
      return `${v.width}:${v.height}`;
    case 'size':
      return `${v.width}x${v.height}`;
    case 'bool':
      return String(v.value);
    case 'none':
      return 'none';
    case 'token':
      return v.name;
    case 'enum':
      return v.value;
    case 'asset':
      return v.name;
    case 'component':
      return v.variant ? `${v.component}.${v.variant}` : v.component;
    case 'list':
      return `[${v.items.map(literalText).join(', ')}]`;
  }
}

/** The properties an element of `component` accepts, without the ones every element has. */
export function propSpecs(
  component: string,
  catalog: Catalog | undefined,
): PropSpec[] {
  if (isPrimitive(component))
    return Object.entries(primitiveProps[component]!).map(([name, type]) => ({
      name,
      type,
      shape: shapeOfName(type, catalog),
      ...(primitiveDefaults[name] ? { default: primitiveDefaults[name] } : {}),
    }));
  const c = catalog?.components.get(component);
  return (c?.props ?? [])
    .filter((p) => p.name !== 'children')
    .map((p) => ({
      name: p.name,
      type: typeText(p.type),
      shape: shapeOf(p.type, catalog),
      ...(p.default ? { default: literalText(p.default) } : {}),
      inheritedFrom: p.inheritedFrom,
    }));
}

/** `width`/`height` exist on every element but `Space`; `id` on all. */
export function commonSpecs(
  component: string,
  catalog: Catalog | undefined,
): PropSpec[] {
  const sizing = (name: string): PropSpec => ({
    name,
    type: 'Sizing',
    shape: shapeOfName('Sizing', catalog),
    default: 'hug',
  });
  return [
    ...(component === 'Space' ? [] : [sizing('width'), sizing('height')]),
    { name: 'id', type: 'Id', shape: { k: 'free' } },
  ];
}

export const allSpecs = (component: string, catalog: Catalog | undefined) => [
  ...propSpecs(component, catalog),
  ...commonSpecs(component, catalog),
];

export function acceptsChildren(
  component: string,
  catalog: Catalog | undefined,
): boolean {
  if (isPrimitive(component)) return component !== 'Space';
  return !!catalog?.components.get(component)?.slot;
}

export const acceptsInteractions = (component: string) =>
  component !== 'List' && component !== 'Space';

/** Token names as written in a `.dac` file: the last segment of the path, once per category. */
export function tokenNames(
  catalog: Catalog | undefined,
  category: string,
): string[] {
  const out = new Set<string>();
  for (const path of catalog?.tokens.keys() ?? [])
    if (path.startsWith(`${category}.`)) out.add(path.split('.').at(-1)!);
  return [...out];
}
