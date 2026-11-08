import { validateParts } from './parts.js';
import { builtinProfiles } from '../builtins/profiles.js';
import { loadFigmaMapping } from '../figma/index.js';
import { loadTokens, tokenCategories } from '../tokens/index.js';
import { tokenResolver } from './tokens.js';
import { collectSymbols } from './symbols.js';
import { diagnostic } from './diagnostics.js';
import { resolveDeclarations, topLevelBlocks } from './declarations.js';
import { createTemplateBuilder } from './templates.js';
import {
  expand,
  makeRematerializer,
  materialize,
  resolveComponentInheritance,
} from './materialize.js';
import { lowerOverrides } from './states.js';
import {
  loadRegistries,
  builtinEnums,
  universalProps,
} from '../metadata/index.js';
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
  const sortedFiles = [...files].sort((a, b) => a.path.localeCompare(b.path));
  for (const file of sortedFiles) {
    if (file.path.endsWith('.json')) continue;
    const p = parse(file.source, file.path);
    diagnostics.push(...p.diagnostics);
    parsed.push({ file, ast: p.ast });
  }
  const { registries, diagnostics: registryDiagnostics } =
    loadRegistries(sortedFiles);
  diagnostics.push(...registryDiagnostics);
  const loadedTokens = loadTokens(sortedFiles);
  diagnostics.push(...loadedTokens.diagnostics);
  const symbols = [...collectSymbols(parsed), ...loadedTokens.symbols];
  const resolveValue = tokenResolver(
    sortedFiles,
    loadedTokens,
    diagnostics,
    symbols,
    new Set(
      topLevelBlocks(parsed)
        .filter(({ block }) => block.kind === 'component')
        .map(({ block }) => name(block.name)),
    ),
    registries,
  );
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
  const requestedProfiles = new Set(
    parsed.flatMap(({ ast }) =>
      blocks(ast.body)
        .filter((block) => block.kind === 'screen')
        .flatMap((block) =>
          props(block)
            .filter((p) => p.name.text === 'targets')
            .flatMap((p) =>
              p.value?.kind === 'list'
                ? p.value.items.flatMap((v) =>
                    v.kind === 'profileName' ? [v.value] : [],
                  )
                : [],
            ),
        ),
    ),
  );
  const declaredProfiles = new Set(
    topLevelBlocks(parsed)
      .filter(({ block }) => block.kind === 'profile')
      .map(({ block }) => name(block.name)),
  );
  for (const builtin of builtinProfiles) {
    if (
      !requestedProfiles.has(builtin.name) ||
      declaredProfiles.has(builtin.name)
    )
      continue;
    const file = {
      path: `dac:profiles/${builtin.name}.dac`,
      source: builtin.source,
    };
    parsed.push({ file, ast: parse(file.source, file.path).ast });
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
  if (registries.enums)
    for (const { file, block } of decls) {
      if (block.kind !== 'component') continue;
      for (const type of propTypeCache.get(name(block.name))?.values() ?? []) {
        const t = type.name.text;
        if (
          ![
            'Text',
            'Number',
            'Bool',
            'Ratio',
            'Icon',
            'Image',
            'Slot',
          ].includes(t) &&
          !tokenCategories[t] &&
          !builtinEnums[t] &&
          !componentSource.has(t) &&
          !Object.hasOwn(registries.enums, t)
        )
          diagnostics.push(
            diagnostic(
              files.find((f) => f.path === type.name.range.file) ?? file,
              type.name.range,
              'DAC054',
              `Unknown enum type ${t}.`,
              'Declare the type in ds/enums.json.',
            ),
          );
      }
    }
  const propertyNames = (type: string) => [
    ...Object.keys(primitivePropTypes[type] ?? {}),
    ...(type === 'Space' ? [] : Object.keys(universalProps)),
    ...(propTypeCache.get(type)?.keys() ?? []),
  ];
  const expectedTypeFor = (
    componentName: string,
    propertyName: string,
  ): string | undefined => {
    const componentType = propTypeCache.get(componentName)?.get(propertyName);
    if (componentType)
      return `${componentType.name.text}${componentType.list ? '[]' : ''}`;
    if (Object.hasOwn(universalProps, propertyName))
      return universalProps[propertyName]!.type;
    return primitivePropTypes[componentName]?.[propertyName];
  };
  for (const { file, block } of decls) {
    if (block.kind !== 'component' || block.native) continue;
    const declaredProps = declarationData!.propCache.get(name(block.name))!;
    const warned = new Set<string>();
    for (const element of blocks(block.body).filter(
      (b) => b.kind === 'element',
    ))
      for (const property of props(element)) {
        const value = property.value;
        const receivingType = expectedTypeFor(
          name(element.name),
          property.name.text,
        );
        if (
          value?.kind === 'name' &&
          declaredProps.has(value.value) &&
          receivingType
        ) {
          const sourceType = expectedTypeFor(name(block.name), value.value);
          if (sourceType && sourceType !== receivingType)
            diagnostics.push(
              diagnostic(
                file,
                value.range,
                'DAC006',
                `Prop ${value.value} has type ${sourceType}, but this property needs ${receivingType}.`,
                'Pass a prop with the receiving property type.',
              ),
            );
        }
        const spec = tokenCategories[receivingType ?? ''];
        if (
          !spec ||
          value?.kind !== 'name' ||
          !declaredProps.has(value.value) ||
          warned.has(value.value)
        )
          continue;
        const token = loadedTokens.tokens.find(
          (t) =>
            t.path.startsWith(`${spec.category}.`) &&
            t.type === spec.type &&
            t.path.split('.').at(-1) === value.value,
        );
        if (!token) continue;
        const declaration = blocks(block.body)
          .flatMap((b) => b.body)
          .find((n) => n.kind === 'prop' && n.name.text === value.value);
        diagnostics.push({
          ...diagnostic(
            file,
            declaration?.kind === 'prop' ? declaration.name.range : value.range,
            'DAC100',
            `Prop ${value.value} has the same name as the ${spec.category} token ${value.value}, so ${value.value} inside ${name(block.name)} means the prop; rename the prop if you meant the token.`,
            `Rename the prop to ${spec.category} and change ${property.name.text}: ${value.value} to ${property.name.text}: ${spec.category}.`,
          ),
          severity: 'warning',
        });
        warned.add(value.value);
      }
  }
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
  const template = createTemplateBuilder(
    nativeNames,
    expectedTypeFor,
    resolveValue,
  );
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
            value: resolveValue(
              p.value,
              expectedTypeFor(name(b.name), p.name.text),
            ) as LiteralValue,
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
        ...(kids(b, 'parts').length && {
          parts: kids(b, 'parts').flatMap((p) =>
            kids(p, 'part').map((p) => name(p.name)),
          ),
        }),
        extends: b.base?.name?.text ?? null,
        props: ps.map((p) => ({
          name: name(p.name),
          type: propType(p.type),
          default: p.default
            ? (resolveValue(
                p.default,
                p.type
                  ? `${p.type.name.text}${p.type.list ? '[]' : ''}`
                  : undefined,
              ) as LiteralValue)
            : null,
          inheritedFrom: null,
          span: p.range,
        })),
        variants,
        slot: slot
          ? { accepts: slot.type?.item?.text ?? null, span: slot.range }
          : null,
        root: root
          ? template(
              root,
              '',
              declarationData!.propCache.get(name(b.name)) ?? new Set(),
            )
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
      const rematerialize = makeRematerializer(
        templatesByPin,
        screenBase,
        components,
        componentRoots,
      );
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
          resolveValue,
          propertyNames,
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
        name: screenIrName,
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
  if (!inheritanceResolved) {
    resolveComponentInheritance(components, diagnostics, files);
    componentRoots.clear();
    for (const component of components)
      if (component.root) componentRoots.set(component.name, component.root);
  }
  const figma = loadFigmaMapping(sortedFiles, components);
  diagnostics.push(...figma.diagnostics);
  symbols.push(...figma.symbols);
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
        makeRematerializer(
          screenTemplates.get(base.name) ?? new Map(),
          base.name,
          components,
          componentRoots,
        ),
        resolveValue,
        propertyNames,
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
        makeRematerializer(
          screenTemplates.get(
            variant.variantOf!.form === 'replacement'
              ? variant.name
              : base.name,
          ) ?? new Map(),
          base.name,
          components,
          componentRoots,
        ),
        resolveValue,
        propertyNames,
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
  validateParts(components, screens, files, diagnostics);
  if (diagnostics.some((d) => d.severity === 'error'))
    return { diagnostics, symbols };
  const project = {
    version: '0.3',
    ds: { name: dsName, version: dsVersion },
    tokens: loadedTokens.tokens,
    profiles,
    components,
    screens,
  };
  try {
    return {
      project: Project.parse(project),
      registries,
      diagnostics,
      symbols,
      ...(figma.mapping ? { figmaMapping: figma.mapping } : {}),
    };
  } catch {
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
  } catch {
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
