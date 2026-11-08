import {
  FigmaMapping,
  compile,
  enumValues,
  primitiveAcceptsChildren,
  primitiveAcceptsInteractions,
  primitiveNames,
  primitiveProps,
  tokenCategories,
  tokenIndex,
  universalProps,
} from '@dac/compiler';
import type { TokenIndex } from '@dac/compiler';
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
  registries?: CompileResult['registries'];
  project: ir.Project;
  figma: FigmaMapping | undefined;
  components: Map<string, ir.Component>;
  tokens: Map<string, Token>;
  tokenIndex: TokenIndex;
}

export function makeCatalog(
  result: Pick<CompileResult, 'project' | 'figmaMapping' | 'registries'>,
): Catalog | undefined {
  const { project } = result;
  if (!project) return undefined;
  return {
    project,
    registries: result.registries,
    figma: result.figmaMapping,
    components: new Map(project.components.map((c) => [c.name, c])),
    tokens: new Map((project.tokens ?? []).map((t) => [t.path, t])),
    tokenIndex: tokenIndex(project.tokens ?? []),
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

export type Shape =
  | { k: 'token'; typeName: string; category: string; keywords: string[] }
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

export const isPrimitive = (name: string) => primitiveNames.has(name);
export const primitiveList = [...primitiveNames];

function shapeOfName(type: string, catalog: Catalog | undefined): Shape {
  const token = tokenCategories[type];
  if (token)
    return {
      k: 'token',
      typeName: type,
      category: token.category,
      keywords: token.keywords ?? [],
    };
  if (type === 'Bool') return { k: 'bool' };
  if (type === 'Component') return { k: 'component' };
  return {
    k: 'enum',
    type,
    values: enumValues(
      type,
      [...(catalog?.components.values() ?? [])],
      catalog?.registries,
    ),
  };
}

function shapeOf(t: ir.PropType, catalog: Catalog | undefined): Shape {
  switch (t.kind) {
    case 'icon':
    case 'image': {
      const values =
        catalog?.registries?.assets?.[t.kind === 'icon' ? 'icons' : 'images'];
      // Without assets.json, keep the registry-less behaviour (free values).
      if (!values) return { k: 'free' };
      return { k: 'enum', type: t.kind === 'icon' ? 'Icon' : 'Image', values };
    }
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
    return Object.entries(primitiveProps[component]!).map(([name, p]) => {
      const type = p.type ?? 'Component';
      return {
        name,
        type,
        shape: shapeOfName(type, catalog),
        ...(p.default ? { default: p.default } : {}),
      };
    });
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

/** `id` on every element; components also take the universal `width`/`height`. */
export function commonSpecs(
  component: string,
  catalog: Catalog | undefined,
): PropSpec[] {
  const universal = isPrimitive(component)
    ? []
    : Object.entries(universalProps).map(([name, p]) => ({
        name,
        type: p.type!,
        shape: shapeOfName(p.type!, catalog),
        ...(p.default ? { default: p.default } : {}),
      }));
  return [...universal, { name: 'id', type: 'Id', shape: { k: 'free' } }];
}

export const allSpecs = (component: string, catalog: Catalog | undefined) => [
  ...propSpecs(component, catalog),
  ...commonSpecs(component, catalog),
];

export function acceptsChildren(
  component: string,
  catalog: Catalog | undefined,
): boolean {
  if (isPrimitive(component)) return primitiveAcceptsChildren(component);
  return !!catalog?.components.get(component)?.slot;
}

export const acceptsInteractions = (component: string) =>
  !isPrimitive(component) || primitiveAcceptsInteractions(component);

/** The compiler's own list: names that resolve to exactly one token of the type. */
export function tokenNames(
  catalog: Catalog | undefined,
  typeName: string,
): string[] {
  return catalog?.tokenIndex.leaves(typeName) ?? [];
}
