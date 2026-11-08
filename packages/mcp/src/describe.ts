import { format, parse } from '@dac/compiler';
import type { CompileFile, CompileResult, Diagnostic, ir } from '@dac/compiler';

type Project = ir.Project;
type Component = ir.Component;
type PropType = ir.PropType;
type Value = ir.LiteralValue;

const typeName = (t: PropType): string =>
  t.kind === 'ds'
    ? t.name
    : t.kind === 'component'
      ? t.component
      : t.kind === 'list'
        ? `${typeName(t.of)}[]`
        : t.kind[0]!.toUpperCase() + t.kind.slice(1);

const literal = (v: Value): string => {
  switch (v.kind) {
    case 'string':
      return JSON.stringify(v.value);
    case 'number':
    case 'bool':
      return String(v.value);
    case 'ratio':
      return `${v.width}:${v.height}`;
    case 'size':
      return `${v.width}x${v.height}`;
    case 'none':
      return 'none';
    case 'token':
      return v.name;
    case 'enum':
      return v.value;
    case 'asset':
      return v.name;
    case 'component':
      return `${v.component}${v.variant ? `.${v.variant}` : ''}`;
    case 'list':
      return `[${v.items.map(literal).join(', ')}]`;
  }
};

const propLine = (p: ir.PropDecl) =>
  `${p.name}: ${typeName(p.type)}${p.default ? ` = ${literal(p.default)}` : ''}`;

const kindOf = (c: Component) => (c.native ? 'native' : 'composed');
const slotLine = (c: Component) =>
  c.slot ? `Slot<${c.slot.accepts ?? 'any'}>` : undefined;

export function listComponents(project: Project) {
  return project.components.map((c) => ({
    name: c.name,
    kind: kindOf(c),
    parts: c.parts ?? [],
    variants: c.variants.map((v) => v.name),
    props: c.props.map(propLine).join(', '),
  }));
}

export function getComponent(
  project: Project,
  mapping: CompileResult['figmaMapping'],
  name: string,
) {
  const c = project.components.find((x) => x.name === name);
  if (!c) return undefined;
  const figma = mapping?.components[name];
  return {
    name: c.name,
    kind: kindOf(c),
    parts: c.parts ?? [],
    extends: c.extends,
    props: c.props.map((p) => ({
      name: p.name,
      type: typeName(p.type),
      default: p.default ? literal(p.default) : null,
      ...(p.inheritedFrom ? { inheritedFrom: p.inheritedFrom } : {}),
    })),
    variants: c.variants.map((v) => ({
      name: v.name,
      sets: Object.fromEntries(
        Object.entries(v.values).map(([k, x]) => [k, literal(x.value)]),
      ),
    })),
    slot: slotLine(c) ?? null,
    figma: figma
      ? {
          key: figma.key,
          variants: Object.fromEntries(
            Object.entries(figma.variants).map(([k, v]) => [k, v.properties]),
          ),
          props: Object.fromEntries(
            Object.entries(figma.props).map(([k, v]) => [
              k,
              `${v.name} (${v.kind})`,
            ]),
          ),
        }
      : null,
  };
}

export function listScreens(project: Project) {
  return project.screens.map((s) => ({
    name: s.name,
    targets: s.targets,
    states: s.states.map((x) => x.name),
    variants: project.screens
      .filter((v) => v.variantOf?.base === s.name)
      .map((v) => v.name),
    ...(s.variantOf ? { variantOf: s.variantOf.base } : {}),
  }));
}

function usedComponents(project: Project, screen: ir.Screen): string[] {
  const byName = new Map(project.components.map((c) => [c.name, c]));
  const seen = new Set<string>();
  const addName = (name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    const c = byName.get(name);
    if (c?.extends) addName(c.extends);
    if (c?.root) walkTemplate(c.root);
  };
  const walkTemplate = (e: ir.TemplateElement) => {
    if (e.kind !== 'primitive') addName(e.type);
    for (const p of Object.values(e.props)) walkValue(p.value);
    for (const k of e.children) if ('localId' in k) walkTemplate(k);
  };
  const walkValue = (v: ir.TemplateValue | Value | ir.Value) => {
    if (v.kind === 'component') {
      addName(v.component);
      if ('element' in v) walk(v.element);
    } else if (v.kind === 'list') for (const i of v.items) walkValue(i);
  };
  const walk = (e: ir.Element) => {
    if (e.kind !== 'primitive') addName(e.type);
    for (const p of Object.values(e.props)) walkValue(p.value);
    for (const k of e.children) walk(k);
  };
  for (const e of screen.elements) walk(e);
  for (const s of screen.states) for (const f of s.effects) walk(f.element);
  return [...seen].sort();
}

const compactComponent = (c: Component) =>
  [
    `${c.name} ${kindOf(c)}`,
    c.props.length ? `props ${c.props.map(propLine).join(', ')}` : '',
    slotLine(c) ? `slot ${slotLine(c)}` : '',
    c.variants.length
      ? `variants ${c.variants.map((v) => v.name).join(', ')}`
      : '',
  ]
    .filter(Boolean)
    .join('; ');

/** The screen's own declaration, cut out by the compiler's AST ranges and formatted by the compiler. */
function declaration(file: CompileFile, screen: ir.Screen): string {
  const at = screen.span.start.offset;
  const block = parse(file.source, file.path).ast.body.find(
    (n) =>
      n.kind === 'screen' &&
      n.range.start.offset <= at &&
      at < n.range.end.offset,
  );
  if (!block) return '';
  const { start, end } = block.range;
  return format(file.source.slice(start.offset, end.offset), file.path).text;
}

export function getScreen(
  project: Project,
  files: CompileFile[],
  name: string,
) {
  const screen = project.screens.find((s) => s.name === name);
  if (!screen) return undefined;
  const file = files.find((f) => f.path === screen.span.file);
  const source = file ? declaration(file, screen) : '';
  const byName = new Map(project.components.map((c) => [c.name, c]));
  const components = usedComponents(project, screen)
    .map((n) => byName.get(n))
    .filter((c): c is Component => !!c)
    .map(compactComponent);
  return {
    file: screen.span.file,
    targets: screen.targets,
    source,
    components,
  };
}

const hex = (n: number) =>
  Math.round(n * 255)
    .toString(16)
    .padStart(2, '0');

function tokenValue(v: unknown): unknown {
  if (typeof v !== 'object' || v === null) return v;
  const o = v as Record<string, unknown>;
  if (typeof o.hex === 'string') return o.hex;
  if (Array.isArray(o.components) && o.colorSpace === 'srgb')
    return `#${o.components.map((c) => hex(Number(c))).join('')}`;
  if (typeof o.value === 'number' && typeof o.unit === 'string')
    return `${o.value}${o.unit}`;
  return v;
}

export function listTokens(project: Project, category?: string) {
  const out: Record<string, Record<string, unknown>> = {};
  for (const t of project.tokens ?? []) {
    const [cat, ...rest] = t.path.split('.');
    if (!cat || (category && cat !== category)) continue;
    const light = tokenValue(t.values.light);
    const dark = tokenValue(t.values.dark);
    (out[cat] ??= {})[rest.join('.')] =
      JSON.stringify(light) === JSON.stringify(dark) ? light : { light, dark };
  }
  return out;
}

export const diagnosticsJson = (diagnostics: Diagnostic[], files: number) => {
  const errors = diagnostics.filter((d) => d.severity === 'error').length;
  return {
    diagnostics: diagnostics.map(
      ({ file, range, code, severity, message, hint }) => ({
        file,
        range,
        code,
        severity,
        message,
        hint,
      }),
    ),
    summary: { errors, warnings: diagnostics.length - errors, files },
  };
};
