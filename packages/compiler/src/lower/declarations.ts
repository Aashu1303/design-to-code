import type {
  Block,
  File,
  Name,
  PropDeclaration,
  TypeNode,
  Value as AstValue,
} from '../parser/ast.js';
import type { Diagnostic, SourceRange } from '../diagnostics.js';
import type { CompileFile, SymbolEntry } from './types.js';
import { diagnostic } from './diagnostics.js';
import {
  primitiveAcceptsChildren,
  slotAccepts,
  universalProps,
} from '../metadata/index.js';
import {
  blocks,
  kids,
  name,
  nodesDeep,
  primitiveNames,
  primitivePropTypes,
  props,
  valueNames,
} from './syntax.js';

export const topLevelBlocks = (parsed: { file: CompileFile; ast: File }[]) =>
  parsed.flatMap(({ file, ast }) =>
    ast.body
      .filter((node): node is Block => 'body' in node)
      .map((block) => ({ file, block })),
  );

export function resolveDeclarations(
  parsed: { file: CompileFile; ast: File }[],
  diagnostics: Diagnostic[],
  allBlocks = topLevelBlocks(parsed),
) {
  const declared = new Map<SymbolEntry['kind'], Map<string, Name>>();
  const add = (
    kind: SymbolEntry['kind'],
    n: Name | undefined,
    file: string,
    scope = '',
  ) => {
    if (!n) return;
    const table = declared.get(kind) ?? new Map<string, Name>();
    declared.set(kind, table);
    const key = scope ? `${scope}.${n.text}` : n.text;
    const first = table.get(key);
    if (first) {
      const source = parsed.find((f) => f.file.path === file)!.file;
      diagnostics.push(
        diagnostic(
          source,
          n.range,
          kind === 'variant' ? 'DAC016' : 'DAC038',
          `Duplicate ${kind} declaration "${n.text}".`,
          `Rename this declaration; the first is at ${first.range.file}:${first.range.start.line}:${first.range.start.column}.`,
        ),
      );
      return;
    }
    table.set(key, n);
  };
  for (const { file, block } of allBlocks) {
    if (block.kind === 'profile') add('profile', block.name, file.path);
    if (block.kind === 'component') {
      add('component', block.name, file.path);
      for (const variant of kids(block, 'variant'))
        add('variant', variant.name, file.path, name(block.name));
    }
    if (block.kind === 'screen') {
      add(
        'screen',
        block.variant
          ? {
              text: `${name(block.name)}.${block.variant.text}`,
              range: block.variant.range,
            }
          : block.name,
        file.path,
      );
      const screen = block.variant
        ? `${name(block.name)}.${block.variant.text}`
        : name(block.name);
      for (const state of kids(block, 'state'))
        add('state', state.name, file.path, screen);
    }
  }
  const components = declared.get('component') ?? new Map();
  const profiles = declared.get('profile') ?? new Map();
  const screens = declared.get('screen') ?? new Map();
  const states = declared.get('state') ?? new Map();
  const componentVariants = declared.get('variant') ?? new Map();
  const report = (
    file: CompileFile,
    range: SourceRange,
    code: string,
    msg: string,
    hint: string,
    candidates: Iterable<string> = [],
  ) => diagnostics.push(diagnostic(file, range, code, msg, hint, candidates));
  const componentSource = new Map(
    allBlocks
      .filter(({ block }) => block.kind === 'component')
      .map(({ block }) => [name(block.name), block]),
  );
  const componentEdges = new Map<string, Block[]>();
  for (const [componentName, block] of componentSource) {
    const root = kids(block, 'element');
    componentEdges.set(
      componentName,
      root
        .flatMap((node) => [node, ...blocks(node.body)])
        .filter((node) => componentSource.has(name(node.name))),
    );
  }
  const reportedCycles = new Set<string>();
  const completed = new Set<string>();
  const visitComponent = (componentName: string, active: string[]) => {
    if (completed.has(componentName) || active.includes(componentName)) return;
    for (const edge of componentEdges.get(componentName) ?? []) {
      const target = name(edge.name);
      if (target === componentName || active.includes(target)) {
        const key = `${edge.range.file}:${edge.range.start.offset}`;
        if (!reportedCycles.has(key)) {
          reportedCycles.add(key);
          const file = parsed.find(
            (item) => item.file.path === edge.range.file,
          )?.file;
          if (file)
            report(
              file,
              edge.name?.range ?? edge.range,
              'DAC045',
              `Component ${target} is recursively included by ${componentName}.`,
              'Remove the recursive component use.',
            );
        }
        continue;
      }
      visitComponent(target, [...active, componentName]);
    }
    completed.add(componentName);
  };
  for (const componentName of [...componentSource.keys()].sort())
    visitComponent(componentName, []);
  const propCache = new Map<string, Set<string>>();
  const propTypeCache = new Map<string, Map<string, TypeNode>>();
  const componentSlots = new Map<string, { name: string; accepts?: string }>();
  const getComponentProps = (
    component: string,
    visiting = new Set<string>(),
  ): Set<string> => {
    const cached = propCache.get(component);
    if (cached) return cached;
    if (visiting.has(component)) return new Set();
    visiting.add(component);
    const block = componentSource.get(component);
    const names = new Set<string>();
    const types = new Map<string, TypeNode>();
    if (block?.base?.name) {
      const base = block.base.name.text;
      for (const p of getComponentProps(base, visiting)) names.add(p);
      for (const [key, type] of propTypeCache.get(base) ?? [])
        types.set(key, type);
      const slot = componentSlots.get(base);
      if (slot) componentSlots.set(component, slot);
    }
    const propBlock = block ? kids(block, 'props')[0] : undefined;
    for (const p of (propBlock?.body ?? []).filter(
      (n): n is PropDeclaration => n.kind === 'prop',
    )) {
      names.add(name(p.name));
      if (p.type) types.set(name(p.name), p.type);
      if (p.type?.name.text === 'Slot')
        componentSlots.set(component, {
          name: name(p.name),
          ...(p.type.item ? { accepts: p.type.item.text } : {}),
        });
    }
    propCache.set(component, names);
    propTypeCache.set(component, types);
    return names;
  };
  for (const component of componentSource.keys()) getComponentProps(component);
  for (const [component, block] of componentSource) {
    if (!block.base?.name) continue;
    for (const variant of kids(
      componentSource.get(block.base.name.text) ?? block,
      'variant',
    ))
      if (variant.name)
        componentVariants.set(
          `${component}.${variant.name.text}`,
          variant.name,
        );
  }
  const selection = parsed.flatMap(({ ast }) =>
    ast.body.filter((n) => n.kind === 'use'),
  )[0];
  for (const { file, ast } of parsed)
    for (const use of ast.body.filter((n) => n.kind === 'use').slice(0, 1))
      if (
        selection &&
        (use.name?.text !== selection.name?.text ||
          use.version?.text !== selection.version?.text)
      )
        report(
          file,
          use.range,
          'DAC039',
          'All files must pin the same design-system name and version.',
          'Use the same design-system selection throughout this compilation.',
        );
  for (const { file, block } of allBlocks) {
    if (block.kind === 'component') {
      const propNodes = (kids(block, 'props')[0]?.body ?? []).filter(
        (n): n is PropDeclaration => n.kind === 'prop',
      );
      const seenProps = new Set<string>();
      for (const prop of propNodes) {
        const propName = name(prop.name);
        if (seenProps.has(propName))
          report(
            file,
            prop.name.range,
            'DAC038',
            `${name(block.name)} declares prop ${propName} more than once.`,
            'Keep one declaration for this prop.',
          );
        seenProps.add(propName);
      }
      const slotNodes = propNodes.filter((p) => p.type?.name.text === 'Slot');
      if (slotNodes.length > 1)
        report(
          file,
          slotNodes[1]!.name.range,
          'DAC029',
          `${name(block.name)} declares more than one slot prop.`,
          'Keep only children: Slot.',
        );
      else if (slotNodes.length === 1 && slotNodes[0]!.name.text !== 'children')
        report(
          file,
          slotNodes[0]!.name.range,
          'DAC028',
          'A slot prop must be named children.',
          'Rename this prop to children.',
        );
      const variants = kids(block, 'variant');
      const propNames = getComponentProps(name(block.name));
      for (const variant of variants) {
        if (variant.name && propNames.has(variant.name.text))
          report(
            file,
            variant.name.range,
            'DAC017',
            `Variant ${variant.name.text} has the same name as a prop.`,
            'Rename the variant.',
          );
        for (const property of props(variant))
          if (!propNames.has(property.name.text))
            report(
              file,
              property.name.range,
              'DAC018',
              `${name(block.name)} has no prop named ${property.name.text}.`,
              'Set a declared prop in this variant.',
              propNames,
            );
      }
      const root = kids(block, 'element')[0];
      const markers = root
        ? nodesDeep(root.body).filter((n) => n.kind === 'children')
        : [];
      const native =
        !!block.native ||
        (!!block.base?.name &&
          componentSource.get(block.base.name.text)?.native);
      const partNodes = kids(block, 'parts').flatMap((p) => kids(p, 'part'));
      const seenParts = new Set<string>();
      for (const part of partNodes) {
        if (seenParts.has(name(part.name)))
          report(
            file,
            part.range,
            'DAC059',
            'Duplicate part declaration.',
            'Keep each part once.',
          );
        seenParts.add(name(part.name));
      }
      if (kids(block, 'parts').length && block.base)
        report(
          file,
          kids(block, 'parts')[0]!.range,
          'DAC062',
          'An extension cannot redeclare parts.',
          'Inherit the base parts unchanged.',
        );
      else if (kids(block, 'parts').length && !native)
        report(
          file,
          kids(block, 'parts')[0]!.range,
          'DAC058',
          'Only native components can declare parts.',
          'Remove this parts block.',
        );
      if (native && root)
        report(
          file,
          root.name?.range ?? root.range,
          'DAC019',
          `${name(block.name)} is native and cannot have a root element.`,
          'Remove the root element.',
        );
      if (!native && !root && !block.base)
        report(
          file,
          block.name?.range ?? block.range,
          'DAC021',
          `${name(block.name)} needs a root element.`,
          'Add one design-system component or layout primitive as its root.',
        );
      if (slotNodes.length <= 1 && (root || !block.base)) {
        const hasSlot =
          slotNodes.length === 1 ||
          (!!block.base?.name && componentSlots.has(block.base.name.text));
        if (markers.length && (native || !hasSlot))
          report(
            file,
            markers[0]!.range,
            'DAC027',
            `${name(block.name)} has a children marker but no usable slot.`,
            'Declare children: Slot or remove the marker.',
          );
        else if (!native && hasSlot && markers.length === 0)
          report(
            file,
            root?.range ?? block.range,
            'DAC025',
            `${name(block.name)} declares a slot but has no children marker.`,
            'Add children under its root element.',
          );
        else if (!native && hasSlot && markers.length > 1)
          report(
            file,
            markers[1]!.range,
            'DAC026',
            `${name(block.name)} has more than one children marker.`,
            'Keep exactly one children marker.',
          );
      }
    }
    if (
      block.kind === 'screen' &&
      nodesDeep(block.body).some((n) => n.kind === 'children')
    ) {
      const marker = nodesDeep(block.body).find((n) => n.kind === 'children');
      if (marker)
        report(
          file,
          marker.range,
          'DAC027',
          'A screen cannot contain a children marker.',
          'Remove the marker and write elements directly.',
        );
    }
  }
  for (const { file, ast } of parsed) {
    for (const profile of ast.body.filter(
      (node): node is Block => 'body' in node && node.kind === 'profile',
    )) {
      const profileProps = props(profile);
      const seen = new Set<string>();
      for (const property of profileProps) {
        if (seen.has(property.name.text))
          report(
            file,
            property.name.range,
            'DAC038',
            `Profile ${name(profile.name)} repeats ${property.name.text}.`,
            'Keep one declaration for this profile field.',
          );
        seen.add(property.name.text);
        if (!['platform', 'viewport', 'density'].includes(property.name.text))
          report(
            file,
            property.name.range,
            'DAC005',
            `Profile ${name(profile.name)} has no field named ${property.name.text}.`,
            'Use platform, viewport, density, or the safeArea group.',
          );
      }
      for (const field of ['platform', 'viewport', 'density'])
        if (!seen.has(field))
          report(
            file,
            profile.name?.range ?? profile.range,
            'DAC049',
            `Profile ${name(profile.name)} is missing ${field}.`,
            `Add ${field} with a valid profile value.`,
          );
      const platform = profileProps.find((p) => p.name.text === 'platform');
      if (
        platform &&
        (platform.value?.kind !== 'name' ||
          !['ios', 'android', 'web'].includes(platform.value.value))
      )
        report(
          file,
          platform.value?.range ?? platform.name.range,
          'DAC006',
          'Profile.platform must be ios, android, or web.',
          'Choose ios, android, or web.',
        );
      const viewport = profileProps.find((p) => p.name.text === 'viewport');
      if (
        viewport &&
        (viewport.value?.kind !== 'size' ||
          viewport.value.value
            .split('x')
            .some((dimension) => Number(dimension) <= 0))
      )
        report(
          file,
          viewport.value?.range ?? viewport.name.range,
          'DAC006',
          'Profile.viewport must be a positive width x height size.',
          'Use a positive size such as 393x852.',
        );
      const density = profileProps.find((p) => p.name.text === 'density');
      if (
        density &&
        (density.value?.kind !== 'number' || Number(density.value.value) <= 0)
      )
        report(
          file,
          density.value?.range ?? density.name.range,
          'DAC006',
          'Profile.density must be a positive number.',
          'Use a number greater than 0.',
        );
      const safeAreas = kids(profile, 'group').filter(
        (group) => name(group.name) === 'safeArea',
      );
      if (safeAreas.length > 1)
        report(
          file,
          safeAreas[1]!.name?.range ?? safeAreas[1]!.range,
          'DAC038',
          `Profile ${name(profile.name)} repeats safeArea.`,
          'Keep one safeArea group.',
        );
      for (const safeArea of safeAreas) {
        const sides = new Set<string>();
        for (const property of props(safeArea)) {
          if (sides.has(property.name.text))
            report(
              file,
              property.name.range,
              'DAC038',
              `Profile ${name(profile.name)} repeats safeArea.${property.name.text}.`,
              'Keep one declaration for this safe-area side.',
            );
          sides.add(property.name.text);
          if (
            !['top', 'bottom', 'leading', 'trailing'].includes(
              property.name.text,
            )
          )
            report(
              file,
              property.name.range,
              'DAC005',
              `safeArea has no side named ${property.name.text}.`,
              'Use top, bottom, leading, or trailing.',
            );
          if (
            property.value?.kind !== 'number' ||
            Number(property.value.value) < 0
          )
            report(
              file,
              property.value?.range ?? property.name.range,
              'DAC006',
              `safeArea.${property.name.text} must be a non-negative number.`,
              'Use a number greater than or equal to 0.',
            );
        }
      }
    }
    const uses = ast.body.filter((n) => n.kind === 'use');
    if (uses.length > 1)
      report(
        file,
        uses[1]!.range,
        'DAC039',
        'A file may declare only one design system.',
        'Remove the extra use line.',
      );
    if (
      uses.length === 0 &&
      ast.body.some(
        (n) => 'body' in n && (n.kind === 'component' || n.kind === 'screen'),
      )
    )
      report(
        file,
        ast.body.find(
          (n): n is Block =>
            'body' in n && (n.kind === 'component' || n.kind === 'screen'),
        )!.range,
        'DAC039',
        'A file with components or screens must select a design system.',
        'Add one use design-system@version line at the top of this file.',
      );
    for (const b of blocks(ast.body)) {
      if (b.kind === 'profile') {
        if (b.body.some((n) => n.kind === 'interaction'))
          report(
            file,
            b.body.find((n) => n.kind === 'interaction')!.range,
            'DAC040',
            'Profiles cannot have interactions.',
            'Remove the interaction from this profile.',
          );
        continue;
      }
      if (b.kind === 'group')
        for (const node of b.body) {
          if (
            node.kind !== 'interaction' ||
            node.action?.kind !== 'go' ||
            !node.action.target ||
            !('name' in node.action.target)
          )
            continue;
          const target = node.action.target;
          const screenName = `${target.name?.text ?? ''}${target.variant ? `.${target.variant.text}` : ''}`;
          if (screenName && !screens.has(screenName))
            report(
              file,
              target.variant
                ? { ...target.name!.range, end: target.variant.range.end }
                : target.name!.range,
              'DAC010',
              `${screenName} is not a screen in this compilation.`,
              'Declare the screen or choose an existing screen.',
              screens.keys(),
            );
        }
      if (b.kind === 'element') {
        const childElements = kids(b, 'element');
        const slot = componentSlots.get(name(b.name));
        if (childElements.length && !slot && components.has(name(b.name)))
          report(
            file,
            childElements[0]!.name?.range ?? childElements[0]!.range,
            'DAC022',
            `${name(b.name)} has no children slot.`,
            'Move the child outside this instance or declare a slot.',
          );
        if (slot?.accepts)
          for (const child of childElements)
            if (!slotAccepts(slot.accepts, name(child.name)))
              report(
                file,
                child.name?.range ?? child.range,
                'DAC023',
                `${name(b.name)}.children accepts only ${slot.accepts} and its variants.`,
                `Replace this child with ${slot.accepts}.`,
              );
        if (
          primitiveNames.has(name(b.name)) &&
          !primitiveAcceptsChildren(name(b.name)) &&
          childElements.length
        )
          report(
            file,
            childElements[0]!.name?.range ?? childElements[0]!.range,
            'DAC042',
            'Space cannot contain child elements.',
            'Remove its children.',
          );
      }
      if (
        b.kind === 'component' &&
        b.base?.name &&
        !components.has(b.base.name.text)
      )
        report(
          file,
          b.base.name.range,
          'DAC004',
          `Unknown base component "${b.base.name.text}".`,
          'Use a declared component as the base.',
          components.keys(),
        );
      if (b.kind === 'screen') {
        if (b.variant && b.base?.name) {
          if (b.base.name.text !== name(b.name))
            report(
              file,
              b.base.name.range,
              'DAC032',
              `${name(b.name)}.${b.variant.text} must extend ${name(b.name)} to match its name.`,
              `Replace ${b.base.name.text} after extends with ${name(b.name)}.`,
            );
          if (b.base.variant)
            report(
              file,
              b.base.variant.range,
              'DAC033',
              'A screen variant must extend a base screen, not another variant.',
              `Extend ${b.base.name.text} instead.`,
            );
        }
        if (b.base?.name && !screens.has(b.base.name.text))
          report(
            file,
            b.base.name.range,
            'DAC046',
            `Unknown base screen "${b.base.name.text}".`,
            'Use a declared base screen.',
            screens.keys(),
          );
        if (b.body.some((n) => n.kind === 'interaction'))
          report(
            file,
            b.body.find((n) => n.kind === 'interaction')!.range,
            'DAC040',
            'Screen properties cannot have interactions.',
            'Put interactions on an element.',
          );
        const target = props(b).find((p) => p.name.text === 'targets')?.value;
        for (const n of valueNames(target)) {
          if (!profiles.has(n.text))
            report(
              file,
              n.range,
              'DAC014',
              `${n.text} is not a target profile in this compilation.`,
              'Declare the profile or choose an existing profile.',
            );
        }
      }
      if (b.kind === 'element') {
        const properties = new Set<string>();
        const triggers = new Set<string>();
        for (const node of b.body) {
          if (node.kind === 'property') {
            if (properties.has(node.name.text))
              report(
                file,
                node.name.range,
                'DAC038',
                `${name(b.name)} repeats property ${node.name.text}.`,
                'Keep one declaration for this property.',
              );
            properties.add(node.name.text);
          }
          if (node.kind === 'interaction' && node.event) {
            if (triggers.has(`${node.event.text}:${node.part?.text ?? ''}`))
              report(
                file,
                node.event.range,
                node.part ? 'DAC060' : 'DAC048',
                `${name(b.name)} has more than one ${node.event.text} interaction.`,
                'Keep one interaction for this trigger.',
              );
            triggers.add(`${node.event.text}:${node.part?.text ?? ''}`);
          }
        }
        const componentName = name(b.name);
        const isPrimitive = primitiveNames.has(componentName);
        if (!isPrimitive && !components.has(componentName)) {
          report(
            file,
            b.name?.range ?? b.range,
            'DAC004',
            `${componentName} is not a component in this design system or your files.`,
            'Use a declared component or declare this component.',
            [...components.keys(), ...primitiveNames],
          );
        }
        if (
          components.has(componentName) &&
          b.variant &&
          !componentVariants.has(`${componentName}.${b.variant.text}`)
        )
          report(
            file,
            b.variant.range,
            'DAC009',
            `${componentName} has no variant named ${b.variant.text}.`,
            'Choose a declared variant or remove the variant name.',
            [...componentVariants.keys()]
              .filter((k) => k.startsWith(`${componentName}.`))
              .map((k) => k.slice(componentName.length + 1)),
          );
        for (const node of b.body) {
          if (node.kind === 'property') {
            const known = isPrimitive || components.has(componentName);
            if (known && node.name.text === 'children')
              report(
                file,
                node.name.range,
                'DAC024',
                'Children must be written as elements under the instance, not as a property.',
                'Write each child element on its own indented line.',
              );
            const valid = isPrimitive
              ? new Set([
                  'id',
                  ...Object.keys(primitivePropTypes[componentName] ?? {}),
                ])
              : new Set([
                  'id',
                  ...Object.keys(universalProps),
                  ...(propCache.get(componentName) ?? []),
                ]);
            if (known && !valid.has(node.name.text))
              report(
                file,
                node.name.range,
                'DAC005',
                `${componentName} has no property named ${node.name.text}.`,
                'Use a property declared for this element.',
                valid,
              );
            const references =
              node.value?.kind === 'list'
                ? node.value.items.filter(
                    (v): v is Extract<AstValue, { kind: 'reference' }> =>
                      v.kind === 'reference',
                  )
                : node.value?.kind === 'reference'
                  ? [node.value]
                  : [];
            for (const ref of references) {
              const refName = name(ref.name);
              if (!components.has(refName))
                report(
                  file,
                  ref.name?.range ?? ref.range,
                  'DAC004',
                  `${refName} is not a component in this design system or your files.`,
                  'Use a declared component or declare this component.',
                  [...components.keys(), ...primitiveNames],
                );
              else if (
                ref.variant &&
                !componentVariants.has(`${refName}.${ref.variant.text}`)
              )
                report(
                  file,
                  ref.variant.range,
                  'DAC009',
                  `${refName} has no variant named ${ref.variant.text}.`,
                  'Choose a declared variant or remove the variant name.',
                  [...componentVariants.keys()]
                    .filter((k) => k.startsWith(`${refName}.`))
                    .map((k) => k.slice(refName.length + 1)),
                );
            }
          }
          if (
            node.kind === 'interaction' &&
            node.action?.kind === 'go' &&
            node.action.target &&
            'name' in node.action.target
          ) {
            const targetName = node.action.target.name?.text ?? '';
            const variant = node.action.target.variant?.text;
            const screenName = variant
              ? `${targetName}.${variant}`
              : targetName;
            if (screenName && !screens.has(screenName))
              report(
                file,
                variant
                  ? {
                      ...node.action.target.name!.range,
                      end: node.action.target.variant!.range.end,
                    }
                  : node.action.target.name!.range,
                'DAC010',
                `${screenName} is not a screen in this compilation.`,
                'Declare the screen or choose an existing screen.',
                screens.keys(),
              );
          }
        }
      }
    }
    const knownStateNames = new Set(
      [...states.keys()].map((key) => key.slice(key.lastIndexOf('.') + 1)),
    );
    for (const component of ast.body.filter(
      (node): node is Block => 'body' in node && node.kind === 'component',
    )) {
      const elements = kids(component, 'element').flatMap((element) => [
        element,
        ...blocks(element.body),
      ]);
      for (const element of elements)
        for (const node of element.body)
          if (node.kind === 'interaction' && node.action?.kind === 'state') {
            const state =
              node.action.target && 'text' in node.action.target
                ? node.action.target.text
                : '';
            if (state && state !== 'default' && !knownStateNames.has(state))
              report(
                file,
                node.action.target && 'range' in node.action.target
                  ? node.action.target.range
                  : node.action.range,
                'DAC041',
                `Unknown state "${state}" in component ${name(component.name)}.`,
                'Use a state declared by a screen that uses this component, or use default.',
                [...knownStateNames, 'default'],
              );
          }
    }
    for (const screen of ast.body.filter(
      (node): node is Block => 'body' in node && node.kind === 'screen',
    )) {
      const screenName = screen.variant
        ? `${name(screen.name)}.${screen.variant.text}`
        : name(screen.name);
      const allowedStates = new Set(
        [screenName, screen.base?.name?.text]
          .filter(Boolean)
          .flatMap((owner) =>
            [...states.keys()]
              .filter((key) => key.startsWith(`${owner}.`))
              .map((key) => key.slice(owner!.length + 1)),
          ),
      );
      const elements = blocks(screen.body).filter(
        (block) => block.kind === 'element' || block.kind === 'group',
      );
      for (const element of elements)
        for (const node of element.body)
          if (node.kind === 'interaction' && node.action?.kind === 'state') {
            const state =
              node.action.target && 'text' in node.action.target
                ? node.action.target.text
                : '';
            if (state && state !== 'default' && !allowedStates.has(state))
              report(
                file,
                node.action.target && 'range' in node.action.target
                  ? node.action.target.range
                  : node.action.range,
                'DAC041',
                `Unknown state "${state}" on screen ${screenName}.`,
                'Use a state declared on this screen or its base, or use default.',
                [...allowedStates, 'default'],
              );
          }
    }
    for (const screen of ast.body.filter(
      (node): node is Block =>
        'body' in node && node.kind === 'screen' && !node.variant,
    )) {
      const targets = props(screen).find(
        (property) => property.name.text === 'targets',
      );
      if (
        !targets ||
        targets.value?.kind !== 'list' ||
        targets.value.items.length === 0
      )
        report(
          file,
          targets?.value?.range ??
            targets?.name.range ??
            screen.name?.range ??
            screen.range,
          'DAC050',
          `Screen ${name(screen.name)} must target at least one profile.`,
          'Add one or more declared profiles to targets.',
        );
    }
  }
  return { propCache, propTypeCache, componentSlots };
}
