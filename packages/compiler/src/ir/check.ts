import type { z } from 'zod';

import {
  PRIMITIVES,
  ProjectShape,
  UNIVERSAL_PROPS,
  type Component,
  type Element,
  type Interaction,
  type Project as ProjectIR,
  type TemplateElement,
  type TemplateValue,
  type Value,
} from './schema.js';

type Path = (string | number)[];
type Report = (message: string, path: Path) => void;

const primitives: readonly string[] = PRIMITIVES;
const universal: readonly string[] = UNIVERSAL_PROPS;
const stackProps = [
  'gap',
  'padding',
  'align',
  'justify',
  'width',
  'height',
  'scroll',
  'snap',
];
const primitiveProps: Record<string, string[]> = {
  Stack: stackProps,
  Row: stackProps,
  List: [
    'divider',
    'overflow',
    'empty',
    'gap',
    'padding',
    'width',
    'height',
    'scroll',
    'snap',
  ],
  Space: ['size'],
};

function accepted(type: string, c: Component | undefined): string[] {
  return c
    ? [...universal, ...c.props.map((p) => p.name)]
    : (primitiveProps[type] ?? []);
}

function checkPropNames(
  keys: string[],
  type: string,
  c: Component | undefined,
  path: Path,
  report: Report,
) {
  const ok = accepted(type, c);
  for (const k of keys)
    if (!ok.includes(k)) report(`"${type}" has no prop "${k}"`, [...path, k]);
}

function duplicates(names: string[]): string[] {
  return names.filter((n, i) => names.indexOf(n) !== i);
}

function checkUnique(
  names: string[],
  what: string,
  path: Path,
  report: Report,
) {
  for (const d of new Set(duplicates(names)))
    report(`duplicate ${what} "${d}"`, path);
}

function checkKind(
  node: { kind: string; type: string; variant: string | null },
  components: Map<string, Component>,
  path: Path,
  report: Report,
): Component | undefined {
  if (node.kind === 'primitive') {
    if (!primitives.includes(node.type))
      report(`"${node.type}" is not a layout primitive`, path);
    if (node.variant !== null)
      report('layout primitives have no variants', path);
    return undefined;
  }
  const c = components.get(node.type);
  if (!c) return (report(`unknown component "${node.type}"`, path), undefined);
  if (c.native !== (node.kind === 'native'))
    report(`kind "${node.kind}" does not match component "${c.name}"`, path);
  if (node.variant !== null && !c.variants.some((v) => v.name === node.variant))
    report(`component "${c.name}" has no variant "${node.variant}"`, path);
  return c;
}

function checkInteractions(
  node: { type: string },
  interactions: Interaction[],
  ctx: { screens: Set<string>; states: Set<string> | null },
  path: Path,
  report: Report,
) {
  checkUnique(
    interactions.map((i) => i.trigger),
    'trigger',
    [...path, 'interactions'],
    report,
  );
  if (
    interactions.length > 0 &&
    (node.type === 'List' || node.type === 'Space')
  )
    report(`${node.type} does not accept interactions`, path);
  interactions.forEach(({ action }, i) => {
    const at = [...path, 'interactions', i, 'action'];
    if (action.kind === 'go' && !ctx.screens.has(action.screen))
      report(`unknown screen "${action.screen}"`, at);
    if (action.kind === 'state' && ctx.states && action.state !== 'default')
      if (!ctx.states.has(action.state))
        report(`unknown state "${action.state}"`, at);
  });
}

function checkComponent(
  c: Component,
  components: Map<string, Component>,
  screens: Set<string>,
  path: Path,
  report: Report,
) {
  if (c.extends !== null) {
    const base = components.get(c.extends);
    if (!base)
      report(`unknown base component "${c.extends}"`, [...path, 'extends']);
    else if (base.extends !== null)
      report('extends is one level only', [...path, 'extends']);
  }
  if (c.native !== (c.root === null))
    report(
      c.native ? 'native components have no root' : 'missing root element',
      path,
    );
  const props = new Set(c.props.map((p) => p.name));
  checkUnique(
    c.props.map((p) => p.name),
    'prop',
    [...path, 'props'],
    report,
  );
  checkUnique(
    c.variants.map((v) => v.name),
    'variant',
    [...path, 'variants'],
    report,
  );
  c.props.forEach((p, i) => {
    if (p.name === 'children' || universal.includes(p.name) || p.name === 'id')
      report(`"${p.name}" cannot be declared as a prop`, [...path, 'props', i]);
  });
  c.variants.forEach((v, i) => {
    for (const k of Object.keys(v.values))
      if (!props.has(k))
        report(`variant sets unknown prop "${k}"`, [...path, 'variants', i, k]);
  });
  if (c.slot?.accepts && !components.has(c.slot.accepts))
    report(`unknown slot type "${c.slot.accepts}"`, [...path, 'slot']);
  if (!c.root) return;
  let marks = 0;
  const walk = (node: TemplateElement, at: Path) => {
    const target = checkKind(node, components, at, report);
    checkPropNames(
      Object.keys(node.props),
      node.type,
      target,
      [...at, 'props'],
      report,
    );
    for (const [k, p] of Object.entries(node.props))
      checkPropRef(p.value, props, [...at, 'props', k], report);
    checkInteractions(
      node,
      node.interactions,
      { screens, states: null },
      at,
      report,
    );
    node.children.forEach((child, i) => {
      if (child.kind === 'slot') marks++;
      else walk(child, [...at, 'children', i]);
    });
  };
  walk(c.root, [...path, 'root']);
  if (marks !== (c.slot ? 1 : 0))
    report(`slot marker must appear ${c.slot ? 'exactly once' : 'nowhere'}`, [
      ...path,
      'root',
    ]);
}

function checkPropRef(
  v: TemplateValue,
  props: Set<string>,
  path: Path,
  report: Report,
) {
  if (v.kind === 'prop' && !props.has(v.name))
    report(`unknown prop "${v.name}"`, path);
}

function collectIds(
  elements: Element[],
  ids: Map<string, Element>,
  report: Report,
  path: Path,
) {
  elements.forEach((el, i) => {
    const at = [...path, i];
    if (ids.has(el.id))
      report(`duplicate element id "${el.id}"`, [...at, 'id']);
    ids.set(el.id, el);
    for (const [k, p] of Object.entries(el.props))
      eachRef(p.value, (ref) =>
        collectIds([ref.element], ids, report, [...at, 'props', k]),
      );
    collectIds(el.children, ids, report, [...at, 'children']);
  });
}

function eachRef(
  v: Value,
  fn: (ref: Extract<Value, { kind: 'component' }>) => void,
) {
  if (v.kind === 'component') fn(v);
  if (v.kind === 'list') v.items.forEach((item) => eachRef(item, fn));
}

function checkElement(
  el: Element,
  components: Map<string, Component>,
  ctx: { screens: Set<string>; states: Set<string> },
  path: Path,
  report: Report,
) {
  const c = checkKind(el, components, path, report);
  checkPropNames(Object.keys(el.props), el.type, c, [...path, 'props'], report);
  if (c) {
    for (const k of c.props.map((p) => p.name))
      if (!(k in el.props))
        report(`unresolved prop "${k}"`, [...path, 'props']);
    if (c.native && !c.slot && el.children.length > 0)
      report(`"${c.name}" has no slot`, [...path, 'children']);
    if (!c.native && el.children.length !== 1)
      report('a composed instance has exactly one child: its expanded root', [
        ...path,
        'children',
      ]);
  } else if (el.type === 'Space' && el.children.length > 0) {
    report('Space has no children', [...path, 'children']);
  }
  checkInteractions(el, el.interactions, ctx, path, report);
  for (const [k, p] of Object.entries(el.props))
    eachRef(p.value, (ref) => {
      const at = [...path, 'props', k, 'element'];
      if (
        ref.element.type !== ref.component ||
        ref.element.variant !== ref.variant
      )
        report('component reference does not match its element', at);
      checkElement(ref.element, components, ctx, at, report);
    });
  el.children.forEach((child, i) =>
    checkElement(child, components, ctx, [...path, 'children', i], report),
  );
}

export function checkProject(project: ProjectIR, report: Report) {
  const components = new Map(project.components.map((c) => [c.name, c]));
  const screens = new Map(project.screens.map((s) => [s.name, s]));
  const profiles = new Set(project.profiles.map((p) => p.name));
  const screenNames = new Set(screens.keys());
  checkUnique(
    project.profiles.map((p) => p.name),
    'profile',
    ['profiles'],
    report,
  );
  checkUnique(
    project.components.map((c) => c.name),
    'component',
    ['components'],
    report,
  );
  checkUnique(
    project.screens.map((s) => s.name),
    'screen',
    ['screens'],
    report,
  );
  project.components.forEach((c, i) =>
    checkComponent(c, components, screenNames, ['components', i], report),
  );
  project.screens.forEach((s, i) => {
    const path = ['screens', i];
    if (s.variantOf) {
      const base = screens.get(s.variantOf.base);
      if (!base)
        report(`unknown base screen "${s.variantOf.base}"`, [
          ...path,
          'variantOf',
        ]);
      else if (base.variantOf)
        report('variants of variants are not allowed', [...path, 'variantOf']);
      if (!s.name.startsWith(`${s.variantOf.base}.`))
        report('a screen variant is named <Base>.<variant>', [...path, 'name']);
    } else if (s.name.includes('.')) {
      report('a dotted screen name needs variantOf', [...path, 'name']);
    }
    s.targets.forEach((t, j) => {
      if (!profiles.has(t))
        report(`unknown profile "${t}"`, [...path, 'targets', j]);
    });
    const prefix = `${s.variantOf?.base ?? s.name}:`;
    const ids = new Map<string, Element>();
    collectIds(s.elements, ids, report, [...path, 'elements']);
    for (const id of ids.keys())
      if (!id.startsWith(prefix))
        report(`id "${id}" must start with "${prefix}"`, path);
    const states = new Set(s.states.map((st) => st.name));
    checkUnique(
      s.states.map((st) => st.name),
      'state',
      [...path, 'states'],
      report,
    );
    if (states.has('default'))
      report('"default" cannot be declared as a state', path);
    const ctx = { screens: screenNames, states };
    s.elements.forEach((el, j) =>
      checkElement(el, components, ctx, [...path, 'elements', j], report),
    );
    s.states.forEach((st, j) => {
      const at = [...path, 'states', j];
      checkUnique(
        st.overrides.map((o) => o.target),
        'override target',
        at,
        report,
      );
      st.overrides.forEach((o, k) => {
        const target = ids.get(o.target);
        if (!target)
          return report(`unknown element "${o.target}"`, [
            ...at,
            'overrides',
            k,
          ]);
        const c =
          target.kind === 'primitive' ? undefined : components.get(target.type);
        checkPropNames(
          Object.keys(o.props),
          target.type,
          c,
          [...at, 'overrides', k, 'props'],
          report,
        );
        checkInteractions(
          target,
          o.interactions,
          ctx,
          [...at, 'overrides', k],
          report,
        );
      });
    });
  });
}

export const Project = ProjectShape.superRefine(
  (project, ctx: z.RefinementCtx) =>
    checkProject(project, (message, path) =>
      ctx.addIssue({ code: 'custom', message, path }),
    ),
);
export type Project = ProjectIR;
