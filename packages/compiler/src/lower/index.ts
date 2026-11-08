import { collectSymbols, collectTokenSymbols } from './symbols.js';
import { diagnostic } from './diagnostics.js';
import { resolveDeclarations, topLevelBlocks } from './declarations.js';
import { astValue, createTemplateBuilder } from './templates.js';
import {
  expand,
  materialize,
  resolveComponentInheritance,
} from './materialize.js';
import { lowerOverrides } from './states.js';
import { blocks, kids, name, primitivePropTypes, props } from './syntax.js';
import type { CompileFile, CompileResult } from './types.js';
export type { CompileFile, CompileResult, SymbolEntry } from './types.js';
import { parse } from '../parser/index.js';
import type {
  Block,
  File,
  Name,
  PropDeclaration,
  Value as AstValue,
  TypeNode,
} from '../parser/ast.js';
import type { Diagnostic, SourceRange } from '../diagnostics.js';
import {
  Project,
  type Component,
  type Element,
  type Interaction,
  type Property as IRProperty,
  type VariantDecl,
  type LiteralValue,
  type State as IRState,
  type Value as IRValue,
  type Profile,
  type PropType as IRPropType,
  type Screen,
  type TemplateElement,
  type TemplateValue,
} from '../ir/index.js';

function lower(files: CompileFile[]): CompileResult {
  const diagnostics: Diagnostic[] = [];
  const parsed: { file: CompileFile; ast: File }[] = [];
  for (const file of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    if (file.path.endsWith('.json')) continue;
    const p = parse(file.source, file.path);
    diagnostics.push(...p.diagnostics);
    parsed.push({ file, ast: p.ast });
  }
  const symbols = [
    ...collectSymbols(parsed),
    ...collectTokenSymbols(
      [...files].sort((a, b) => a.path.localeCompare(b.path)),
    ),
  ];
  const explicitPinRanges = new Map<string, Name>();
  for (const { file, ast } of parsed)
    for (const block of blocks(ast.body)) {
      if (block.kind !== 'element') continue;
      const pin = props(block).find((p) => p.name.text === 'id')?.value;
      if (pin?.kind === 'name')
        explicitPinRanges.set(`${file.path}:${block.range.start.offset}`, {
          text: pin.value,
          range: pin.range,
        });
    }
  const decls = topLevelBlocks(parsed);
  const declarationData = diagnostics.some((d) => d.severity === 'error')
    ? undefined
    : resolveDeclarations(parsed, diagnostics, decls);
  if (diagnostics.some((d) => d.severity === 'error'))
    return { diagnostics, symbols };
  const dsUse = parsed
    .flatMap(({ ast }) => ast.body.filter((n) => n.kind === 'use'))
    .find((n) => n.kind === 'use' && n.name);
  const nativeNames = new Set(
    decls
      .filter((x) => x.block.kind === 'component' && x.block.native)
      .map((x) => name(x.block.name)),
  );
  const dsName = dsUse?.kind === 'use' ? name(dsUse.name) : 'acme-ds';
  const dsVersion = dsUse?.kind === 'use' ? name(dsUse.version) : '0.0';
  const profiles: Profile[] = [];
  const components: Component[] = [];
  const screens: Screen[] = [];
  const screenBlocks = new Map<string, Block>();
  const stateBlocks = new Map<string, Block>();
  for (const { block } of decls) {
    if (block.kind !== 'screen') continue;
    const screenName = block.variant
      ? `${name(block.name)}.${block.variant.text}`
      : name(block.name);
    screenBlocks.set(screenName, block);
    for (const state of kids(block, 'state'))
      stateBlocks.set(`${screenName}.${name(state.name)}`, state);
  }
  const componentRoots = new Map<string, TemplateElement>();
  const screenTemplates = new Map<string, Map<string, TemplateElement>>();
  const componentSource = new Map(
    decls
      .filter(({ block }) => block.kind === 'component')
      .map(({ block }) => [name(block.name), block]),
  );
  const propTypeCache = declarationData!.propTypeCache;
  const expectedTypeFor = (
    componentName: string,
    propertyName: string,
  ): string | undefined => {
    const componentType = propTypeCache.get(componentName)?.get(propertyName)
      ?.name.text;
    if (componentType) return componentType;
    if (propertyName === 'width' || propertyName === 'height') return 'Sizing';
    return primitivePropTypes[componentName]?.[propertyName];
  };
  const propType = (type?: TypeNode): IRPropType => {
    if (!type) return { kind: 'ds', name: 'Text' };
    let item: IRPropType;
    if (type.name.text === 'Text') item = { kind: 'text' };
    else if (type.name.text === 'Number') item = { kind: 'number' };
    else if (type.name.text === 'Bool') item = { kind: 'bool' };
    else if (type.name.text === 'Ratio') item = { kind: 'ratio' };
    else if (type.name.text === 'Icon') item = { kind: 'icon' };
    else if (type.name.text === 'Image') item = { kind: 'image' };
    else if (type.name.text === 'Slot' && type.item)
      item = { kind: 'component', component: type.item.text };
    else if (type.name.text === 'Slot') item = { kind: 'ds', name: 'Slot' };
    else if (componentSource.has(type.name.text))
      item = { kind: 'component', component: type.name.text };
    else item = { kind: 'ds', name: type.name.text };
    return type.list ? { kind: 'list', of: item } : item;
  };
  const template = createTemplateBuilder(nativeNames, expectedTypeFor);
  const orderedDecls = [...decls].sort((a, b) => {
    const order = { profile: 0, component: 1, screen: 2 };
    return (
      (order[a.block.kind as keyof typeof order] ?? 3) -
        (order[b.block.kind as keyof typeof order] ?? 3) ||
      a.file.path.localeCompare(b.file.path) ||
      a.block.range.start.offset - b.block.range.start.offset
    );
  });
  let inheritanceResolved = false;
  for (const { block: b } of orderedDecls) {
    if (b.kind === 'screen' && !inheritanceResolved) {
      resolveComponentInheritance(components, diagnostics, files);
      componentRoots.clear();
      for (const component of components)
        if (component.root) componentRoots.set(component.name, component.root);
      inheritanceResolved = true;
    }
    if (b.kind === 'profile') {
      const kv = props(b);
      const get = (k: string) => kv.find((p) => p.name.text === k)?.value;
      const viewport = get('viewport');
      const raw = (v: AstValue | undefined) =>
        v && 'value' in v ? v.value : '';
      const [w, h] = (raw(viewport) || '0x0').split('x').map(Number);
      const safe = kids(b, 'group').find((x) => x.name?.text === 'safeArea');
      const sv = Object.fromEntries(
        props(safe ?? b).map((p) => [p.name.text, Number(raw(p.value))]),
      );
      profiles.push({
        name: name(b.name),
        platform: raw(get('platform')) as Profile['platform'],
        viewport: { width: w!, height: h! },
        density: Number(raw(get('density'))),
        safeArea: {
          top: sv.top ?? 0,
          bottom: sv.bottom ?? 0,
          leading: sv.leading ?? 0,
          trailing: sv.trailing ?? 0,
        },
        span: b.range,
      });
    } else if (b.kind === 'component') {
      const propBlock = kids(b, 'props')[0];
      const ps =
        propBlock?.body.filter(
          (n): n is PropDeclaration => n.kind === 'prop',
        ) ?? [];
      const variants: VariantDecl[] = kids(b, 'variant').map((v) => {
        const vals: VariantDecl['values'] = {};
        for (const p of props(v))
          vals[p.name.text] = {
            value: astValue(
              p.value,
              propTypeCache.get(name(b.name))?.get(p.name.text)?.name.text,
            ) as unknown as LiteralValue,
            span: p.range,
          };
        return {
          name: name(v.name),
          values: vals,
          inheritedFrom: null,
          span: v.range,
        };
      });
      const root = kids(b, 'element').at(-1);
      const slot = ps.find((p) => p.type?.name.text === 'Slot');
      const ir: Component = {
        name: name(b.name),
        native: !!b.native,
        extends: b.base?.name?.text ?? null,
        props: ps.map((p) => ({
          name: name(p.name),
          type: propType(p.type),
          default: p.default
            ? (astValue(
                p.default,
                p.type?.name.text,
              ) as unknown as LiteralValue)
            : null,
          inheritedFrom: null,
          span: p.range,
        })),
        variants,
        slot: slot
          ? { accepts: slot.type?.item?.text ?? null, span: slot.range }
          : null,
        root: root
          ? template(root, '', new Set(ps.map((p) => name(p.name))))
          : null,
        span: b.range,
      };
      components.push(ir);
      if (ir.root) componentRoots.set(ir.name, ir.root);
    } else if (b.kind === 'screen') {
      const target = props(b).find((p) => p.name.text === 'targets')?.value;
      const targets =
        target?.kind === 'list'
          ? target.items.map((i) => ('value' in i ? i.value : ''))
          : [];
      const elBlocks = kids(b, 'element');
      const screenBase = name(b.name);
      const siblingCounts = new Map<string, number>();
      const templatesByPin = new Map<string, TemplateElement>();
      const elements: Element[] = elBlocks.map((el) => {
        const componentName = name(el.name);
        const ordinal = (siblingCounts.get(componentName) ?? 0) + 1;
        siblingCounts.set(componentName, ordinal);
        const pin = props(el).find((p) => p.name.text === 'id')?.value;
        const elementId =
          pin?.kind === 'name'
            ? `${screenBase}:${pin.value}`
            : `${screenBase}:${componentName}[${ordinal}]`;
        const te = template(el, '', new Set(), ordinal);
        const indexPins = (node: TemplateElement) => {
          const segment = node.localId.split('/').at(-1) ?? '';
          if (/^[a-z]/.test(segment))
            templatesByPin.set(`${screenBase}:${segment}`, node);
          node.children.forEach((child) => {
            if ('localId' in child) indexPins(child);
          });
        };
        indexPins(te);
        return expand(te, components, componentRoots, elementId, screenBase);
      });
      const screenIrName = b.variant
        ? `${name(b.name)}.${b.variant.text}`
        : name(b.name);
      screenTemplates.set(screenIrName, templatesByPin);
      const rematerialize = (
        original: Element,
        overrideProps: Record<string, IRProperty>,
        overrideInteractions: Interaction[],
      ): Element => {
        const sourceTemplate = templatesByPin.get(original.id);
        if (!sourceTemplate)
          return {
            ...original,
            props: { ...original.props, ...overrideProps },
            interactions: [...original.interactions, ...overrideInteractions],
          };
        const props = { ...sourceTemplate.props };
        for (const [key, property] of Object.entries(overrideProps))
          props[key] = {
            value: property.value as TemplateValue,
            span: property.span,
          };
        const interactions = [
          ...sourceTemplate.interactions.filter(
            (current) =>
              !overrideInteractions.some(
                (next) => next.trigger === current.trigger,
              ),
          ),
          ...overrideInteractions,
        ];
        const rebuilt = expand(
          { ...sourceTemplate, props, interactions },
          components,
          componentRoots,
          original.id,
          screenBase,
        );
        return { ...rebuilt, props: { ...rebuilt.props, ...overrideProps } };
      };
      const states: IRState[] = kids(b, 'state').map((st) => {
        const lowered = lowerOverrides(
          kids(st, 'group'),
          screenBase,
          elements,
          files,
          diagnostics,
          'DAC011',
          undefined,
          expectedTypeFor,
          rematerialize,
        );
        return {
          name: name(st.name),
          overrides: lowered.overrides,
          effects: lowered.effects,
          inheritedFrom: null,
          span: st.range,
        };
      });
      screens.push({
        name: b.variant ? `${name(b.name)}.${b.variant.text}` : name(b.name),
        variantOf: b.variant
          ? {
              base: name(b.name),
              form: elBlocks.length ? 'replacement' : 'overrides',
            }
          : null,
        targets,
        elements,
        states,
        span: b.range,
      });
    }
  }
  for (const variant of screens.filter((screen) => screen.variantOf)) {
    const base = screens.find(
      (screen) => screen.name === variant.variantOf!.base,
    );
    const variantBlock = screenBlocks.get(variant.name);
    if (!base || !variantBlock) continue;
    variant.targets = base.targets;
    if (variant.variantOf!.form === 'overrides') {
      const lowered = lowerOverrides(
        kids(variantBlock, 'group'),
        base.name,
        base.elements,
        files,
        diagnostics,
        'DAC011',
        undefined,
        expectedTypeFor,
        (original, overrideProps, overrideInteractions) => {
          const sourceTemplate = screenTemplates
            .get(base.name)
            ?.get(original.id);
          if (!sourceTemplate)
            return {
              ...original,
              props: { ...original.props, ...overrideProps },
              interactions: [...original.interactions, ...overrideInteractions],
            };
          const templateProps = { ...sourceTemplate.props };
          for (const [key, property] of Object.entries(overrideProps))
            templateProps[key] = {
              value: property.value as TemplateValue,
              span: property.span,
            };
          const interactions = [
            ...sourceTemplate.interactions.filter(
              (current) =>
                !overrideInteractions.some(
                  (next) => next.trigger === current.trigger,
                ),
            ),
            ...overrideInteractions,
          ];
          const rebuilt = expand(
            { ...sourceTemplate, props: templateProps, interactions },
            components,
            componentRoots,
            original.id,
            base.name,
          );
          return {
            ...rebuilt,
            props: { ...rebuilt.props, ...overrideProps },
          };
        },
      );
      variant.elements = lowered.elements;
    }
    variant.states = base.states.map((state) => {
      const sourceBlock = stateBlocks.get(`${base.name}.${state.name}`);
      const groups = sourceBlock ? kids(sourceBlock, 'group') : [];
      const lowered = lowerOverrides(
        groups,
        base.name,
        variant.elements,
        files,
        diagnostics,
        'DAC031',
        variant.name,
        expectedTypeFor,
        (original, overrideProps, overrideInteractions) => {
          const sourceTemplate = screenTemplates
            .get(
              variant.variantOf!.form === 'replacement'
                ? variant.name
                : base.name,
            )
            ?.get(original.id);
          if (!sourceTemplate)
            return {
              ...original,
              props: { ...original.props, ...overrideProps },
              interactions: [...original.interactions, ...overrideInteractions],
            };
          const templateProps = { ...sourceTemplate.props };
          for (const [key, property] of Object.entries(overrideProps))
            templateProps[key] = {
              value: property.value as TemplateValue,
              span: property.span,
            };
          const interactions = [
            ...sourceTemplate.interactions.filter(
              (current) =>
                !overrideInteractions.some(
                  (next) => next.trigger === current.trigger,
                ),
            ),
            ...overrideInteractions,
          ];
          const rebuilt = expand(
            { ...sourceTemplate, props: templateProps, interactions },
            components,
            componentRoots,
            original.id,
            base.name,
          );
          return {
            ...rebuilt,
            props: { ...rebuilt.props, ...overrideProps },
          };
        },
      );
      return {
        name: state.name,
        overrides: lowered.overrides,
        effects: lowered.effects,
        inheritedFrom: base.name,
        span: state.span,
      };
    });
  }
  const hydrateValue = (
    value: TemplateValue | IRValue,
    ownerId: string,
    propName: string,
    span: SourceRange,
    suffix = '',
    active: string[] = [],
  ): IRValue => {
    if (value.kind === 'list')
      return {
        kind: 'list',
        items: value.items.map((item, index) =>
          hydrateValue(
            item,
            ownerId,
            propName,
            span,
            `${suffix}[${index + 1}]`,
            active,
          ),
        ),
      } as IRValue;
    if (value.kind === 'prop') return { kind: 'none' };
    if (value.kind !== 'component' || 'element' in value)
      return value as IRValue;
    const referenceKey = `${value.component}.${value.variant ?? ''}`;
    if (active.includes(referenceKey) || active.length > 32) {
      const file = files.find((candidate) => candidate.path === span.file);
      if (file)
        diagnostics.push(
          diagnostic(
            file,
            span,
            'DAC045',
            `Component reference ${referenceKey} recursively includes itself.`,
            'Remove the recursive component reference.',
          ),
        );
      return { kind: 'none' };
    }
    const referenced = components.find(
      (candidate) => candidate.name === value.component,
    );
    if (!referenced) return { kind: 'none' };
    const id = `${ownerId}#${propName}${suffix}`;
    const template: TemplateElement = {
      localId: `${value.component}[1]`,
      kind: referenced.native ? 'native' : 'composed',
      type: value.component,
      variant: value.variant,
      props: {},
      interactions: [],
      children: [],
      span,
    };
    const element = materialize(
      template,
      id,
      components,
      componentRoots,
      undefined,
      {},
      ownerId.split(':')[0] ?? '',
      false,
    );
    return {
      kind: 'component',
      component: value.component,
      variant: value.variant,
      element: hydrateElement(element, [...active, referenceKey]),
    };
  };
  const hydrateElement = (
    element: Element,
    active: string[] = [],
  ): Element => ({
    ...element,
    props: Object.fromEntries(
      Object.entries(element.props).map(([key, property]) => [
        key,
        {
          ...property,
          value: hydrateValue(
            property.value,
            element.id,
            key,
            property.span,
            '',
            active,
          ),
        },
      ]),
    ),
    children: element.children.map((child) => hydrateElement(child, active)),
  });
  for (const screen of screens) {
    screen.elements = screen.elements.map((element) => hydrateElement(element));
    screen.states = screen.states.map((state) => ({
      ...state,
      overrides: state.overrides.map((override) => ({
        ...override,
        props: Object.fromEntries(
          Object.entries(override.props).map(([key, property]) => [
            key,
            {
              ...property,
              value: hydrateValue(
                property.value,
                override.target,
                key,
                property.span,
              ),
            },
          ]),
        ),
      })),
      effects: state.effects.map((effect) => ({
        ...effect,
        element: hydrateElement(effect.element),
      })),
    }));
  }
  if (!inheritanceResolved) {
    resolveComponentInheritance(components, diagnostics, files);
    componentRoots.clear();
    for (const component of components)
      if (component.root) componentRoots.set(component.name, component.root);
  }
  for (const component of components) {
    if (!component.root) continue;
    const seenPins = new Map<string, TemplateElement>();
    const visitTemplate = (node: TemplateElement) => {
      const segment = node.localId.split('/').at(-1) ?? '';
      if (/^[a-z]/.test(segment)) {
        const first = seenPins.get(segment);
        if (first) {
          const file = files.find(
            (candidate) => candidate.path === node.span.file,
          );
          if (file)
            diagnostics.push(
              diagnostic(
                file,
                explicitPinRanges.get(
                  `${node.span.file}:${node.span.start.offset}`,
                )?.range ?? node.span,
                'DAC012',
                `The id ${segment} is already used in component ${component.name}.`,
                `Give this element a different id; the first is at ${first.span.file}:${first.span.start.line}:${first.span.start.column}.`,
              ),
            );
        } else seenPins.set(segment, node);
      }
      node.children.forEach((child) => {
        if ('localId' in child) visitTemplate(child);
      });
    };
    visitTemplate(component.root);
  }
  for (const screen of screens) {
    const seen = new Map<string, Element>();
    const visit = (element: Element) => {
      const first = seen.get(element.id);
      if (first) {
        const file = files.find(
          (candidate) => candidate.path === element.span.file,
        );
        if (file)
          diagnostics.push(
            diagnostic(
              file,
              explicitPinRanges.get(
                `${element.span.file}:${element.span.start.offset}`,
              )?.range ?? element.span,
              'DAC012',
              `The id ${element.id} is already used on screen ${screen.name}.`,
              `Give this element a different id; the first is at ${first.span.file}:${first.span.start.line}:${first.span.start.column}.`,
            ),
          );
      } else seen.set(element.id, element);
      element.children.forEach(visit);
    };
    screen.elements.forEach(visit);
  }
  if (diagnostics.some((d) => d.severity === 'error'))
    return { diagnostics, symbols };
  const project = {
    version: '0.2',
    ds: { name: dsName, version: dsVersion },
    profiles,
    components,
    screens,
  };
  try {
    return { project: Project.parse(project), diagnostics, symbols };
  } catch (e) {
    const location =
      decls.find(({ block }) => block.kind === 'element')?.block ??
      decls.find(({ block }) => block.kind === 'component')?.block ??
      decls[0]?.block;
    const source = files.find((file) => file.path === location?.range.file);
    return {
      diagnostics: [
        ...diagnostics,
        ...(source && location
          ? [
              diagnostic(
                source,
                location.range,
                'DAC047',
                'Lowered IR did not satisfy internal validation.',
                'Check the reported declaration and its required values.',
              ),
            ]
          : []),
      ],
      symbols,
    };
  }
}
export function compile(files: CompileFile[]): CompileResult {
  try {
    return lower(files);
  } catch (error) {
    const file = [...files].sort((a, b) => a.path.localeCompare(b.path))[0];
    if (!file) return { diagnostics: [], symbols: [] };
    const range: SourceRange = {
      file: file.path,
      start: { line: 1, column: 1, offset: 0 },
      end: {
        line: 1,
        column: file.source.length ? 2 : 1,
        offset: Math.min(1, file.source.length),
      },
    };
    return {
      diagnostics: [
        diagnostic(
          file,
          range,
          'DAC047',
          'Compilation could not finish because of an internal compiler error.',
          'Check the reported declaration and its nested elements.',
        ),
      ],
      symbols: [],
    };
  }
}
