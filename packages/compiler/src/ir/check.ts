import type { z } from 'zod';

import {
  PRIMITIVES,
  ProjectShape,
  UNIVERSAL_PROPS,
  type Component,
  type Element,
  type Interaction,
  type Property,
  type Project as ProjectIR,
  type State,
  type TemplateElement,
  type TemplateValue,
  type Value,
} from './schema.js';
import { applyEffects } from './apply.js';
import {
  primitiveAcceptsChildren,
  primitiveAcceptsInteractions,
  primitiveNames,
  primitiveProps as metadataProps,
} from '../metadata/index.js';

type Path = (string | number)[];
type Report = (message: string, path: Path) => void;

const primitives: readonly string[] = PRIMITIVES;
const universal: readonly string[] = UNIVERSAL_PROPS;
const primitiveProps: Record<string, string[]> = Object.fromEntries(
  Object.entries(metadataProps).map(([n, props]) => [n, Object.keys(props)]),
);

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
  ctx: {
    screens: Set<string>;
    states: Set<string> | null;
    components: Map<string, Component>;
  },
  path: Path,
  report: Report,
) {
  checkUnique(
    interactions.map((i) => `${i.trigger}:${i.part ?? ''}`),
    'trigger',
    [...path, 'interactions'],
    report,
  );
  if (
    interactions.length > 0 &&
    primitiveNames.has(node.type) &&
    !primitiveAcceptsInteractions(node.type)
  )
    report(`${node.type} does not accept interactions`, path);
  interactions.forEach(({ action, part, trigger }, i) => {
    if (part && !ctx.components.get(node.type)?.parts?.includes(part))
      report(`unknown part "${part}" on ${node.type}`, path);
    if (
      interactions.some(
        (other) => other.trigger === trigger && !!other.part !== !!part,
      )
    )
      report('bare and part actions share a trigger', path);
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
  checkUnique(c.parts ?? [], 'part', [...path, 'parts'], report);
  if (!c.native && c.parts?.length)
    report('only native components have parts', path);
  if (
    c.extends &&
    JSON.stringify(c.parts ?? []) !==
      JSON.stringify(components.get(c.extends)?.parts ?? [])
  )
    report('extension changes parts', path);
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
    if (universal.includes(p.name) || p.name === 'id')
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
      { screens, states: null, components },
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
  if (v.kind === 'list')
    v.items.forEach((item, i) =>
      checkPropRef(item, props, [...path, 'items', i], report),
    );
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
  fn: (ref: Extract<Value, { kind: 'component' }>, index: string) => void,
  index = '',
) {
  if (v.kind === 'component') fn(v, index);
  if (v.kind === 'list')
    v.items.forEach((item, i) => eachRef(item, fn, `${index}[${i + 1}]`));
}

type Ctx = {
  screens: Set<string>;
  states: Set<string>;
  components: Map<string, Component>;
};

function checkRefs(
  ownerId: string,
  props: Record<string, Property>,
  components: Map<string, Component>,
  ctx: Ctx,
  path: Path,
  report: Report,
) {
  for (const [k, p] of Object.entries(props))
    eachRef(p.value, (ref, index) => {
      const at = [...path, k, 'value', 'element'];
      if (
        ref.element.type !== ref.component ||
        ref.element.variant !== ref.variant
      )
        report('component reference does not match its element', at);
      const id = `${ownerId}#${k}${index}`;
      if (ref.element.id !== id)
        report(`component reference element id must be "${id}"`, at);
      checkElement(ref.element, components, ctx, at, report);
    });
}

function checkElement(
  el: Element,
  components: Map<string, Component>,
  ctx: Ctx,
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
  } else if (
    primitiveNames.has(el.type) &&
    !primitiveAcceptsChildren(el.type) &&
    el.children.length > 0
  ) {
    report(`${el.type} has no children`, [...path, 'children']);
  }
  checkInteractions(el, el.interactions, ctx, path, report);
  checkRefs(el.id, el.props, components, ctx, [...path, 'props'], report);
  el.children.forEach((child, i) =>
    checkElement(child, components, ctx, [...path, 'children', i], report),
  );
}

export function checkProject(project: ProjectIR, report: Report) {
  if (project.tokens) {
    const table = new Map(project.tokens.map((token) => [token.path, token]));
    checkUnique(
      project.tokens.map((token) => token.path),
      'token',
      ['tokens'],
      report,
    );
    const visit = (value: unknown, path: Path) => {
      if (!value || typeof value !== 'object') return;
      if (Array.isArray(value)) {
        value.forEach((item, i) => visit(item, [...path, i]));
        return;
      }
      const record = value as Record<string, unknown>;
      if (record.kind === 'token') {
        const key = `${String(record.category)}.${String(record.name)}`;
        if (!table.has(key)) report(`unknown token "${key}"`, path);
      }
      for (const [key, child] of Object.entries(record))
        if (path.length !== 0 || key !== 'tokens') visit(child, [...path, key]);
    };
    visit(project, []);
  }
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
    const checkTree = (elements: Element[], at: Path) => {
      const ids = new Map<string, Element>();
      collectIds(elements, ids, report, at);
      for (const id of ids.keys())
        if (!id.startsWith(prefix))
          report(`id "${id}" must start with "${prefix}"`, at);
      return ids;
    };
    const ids = checkTree(s.elements, [...path, 'elements']);
    const states = new Set(s.states.map((st) => st.name));
    checkUnique(
      s.states.map((st) => st.name),
      'state',
      [...path, 'states'],
      report,
    );
    if (states.has('default'))
      report('"default" cannot be declared as a state', path);
    const ctx = { screens: screenNames, states, components };
    s.elements.forEach((el, j) =>
      checkElement(el, components, ctx, [...path, 'elements', j], report),
    );
    s.states.forEach((st, j) =>
      checkState(st, ids, components, ctx, [...path, 'states', j], report),
    );
    s.states.forEach((st, j) =>
      checkTree(applyEffects(s.elements, st.effects), [
        ...path,
        'states',
        j,
        'effects',
      ]),
    );
  });
}

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

function checkState(
  st: State,
  ids: Map<string, Element>,
  components: Map<string, Component>,
  ctx: Ctx,
  path: Path,
  report: Report,
) {
  checkUnique(
    st.overrides.map((o) => o.target),
    'override target',
    [...path, 'overrides'],
    report,
  );
  if (
    !same(
      st.effects.map((e) => e.target),
      st.overrides.map((o) => o.target),
    )
  )
    report('effects must target the override groups, in order', [
      ...path,
      'effects',
    ]);
  st.overrides.forEach((o, k) => {
    const at = [...path, 'overrides', k];
    const target = ids.get(o.target);
    if (!target) return report(`unknown element "${o.target}"`, at);
    const c =
      target.kind === 'primitive' ? undefined : components.get(target.type);
    checkPropNames(
      Object.keys(o.props),
      target.type,
      c,
      [...at, 'props'],
      report,
    );
    checkInteractions(target, o.interactions, ctx, at, report);
    checkRefs(o.target, o.props, components, ctx, [...at, 'props'], report);
    const effect = st.effects.find((e) => e.target === o.target);
    if (!effect) return;
    const el = effect.element;
    const eat = [...path, 'effects', st.effects.indexOf(effect), 'element'];
    if (
      el.id !== o.target ||
      el.type !== target.type ||
      el.variant !== target.variant
    )
      report('effect element must be the target element', eat);
    for (const [name, p] of Object.entries(o.props))
      if (!same(el.props[name]?.value, p.value))
        report(`effect does not apply override "${name}"`, eat);
    for (const i of o.interactions)
      if (!el.interactions.some((e) => same(e, i)))
        report(`effect does not apply "on ${i.trigger}"`, eat);
    checkElement(el, components, ctx, eat, report);
  });
}

export const Project = ProjectShape.superRefine(
  (project, ctx: z.RefinementCtx) =>
    checkProject(project, (message, path) =>
      ctx.addIssue({ code: 'custom', message, path }),
    ),
);
export type Project = ProjectIR;
