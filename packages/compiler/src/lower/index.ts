import { parse } from '../parser/index.js';
import type {
  Block,
  File,
  Name,
  Node,
  Property as AstProperty,
  Value as AstValue,
} from '../parser/ast.js';
import {
  renderFrame,
  type Diagnostic,
  type SourceRange,
} from '../diagnostics.js';
import {
  Project,
  type Component,
  type Element,
  type Interaction,
  type Property as IRProperty,
  type VariantDecl,
  type LiteralValue,
  type Override,
  type State as IRState,
  type Value as IRValue,
  type Profile,
  type Project as ProjectIR,
  type Screen,
  type TemplateElement,
  type TemplateValue,
} from '../ir/index.js';

export interface CompileFile {
  path: string;
  source: string;
}
export interface SymbolEntry {
  kind:
    'component' | 'screen' | 'profile' | 'token' | 'variant' | 'state' | 'id';
  name: string;
  file: string;
  range: SourceRange;
  declaration: boolean;
}
export interface CompileResult {
  project?: ProjectIR;
  diagnostics: Diagnostic[];
  symbols: SymbolEntry[];
}
const name = (n?: Name) => n?.text ?? '';
const kids = (b: Block, kind?: string) =>
  b.body.filter((n): n is Block => 'body' in n && (!kind || n.kind === kind));
const props = (b: Block) =>
  b.body.filter((n): n is AstProperty => n.kind === 'property');
const lowerInteraction = (node: Node): Interaction | undefined => {
  if (node.kind !== 'interaction' || !node.event || !node.action) return;
  const a = node.action;
  return {
    trigger: node.event.text as Interaction['trigger'],
    action:
      a.kind === 'back'
        ? { kind: 'back' }
        : a.kind === 'state'
          ? { kind: 'state', state: name(a.target as Name) }
          : {
              kind: 'go',
              screen:
                a.target && 'name' in a.target
                  ? `${a.target.name?.text ?? ''}${a.target.variant ? `.${a.target.variant.text}` : ''}`
                  : '',
              presentation: (a.presentation?.text ?? 'push') as
                'push' | 'sheet' | 'modal',
            },
    span: node.range,
  };
};
const blocks = (nodes: Node[]): Block[] =>
  nodes.flatMap((n) => ('body' in n ? [n, ...blocks(n.body)] : []));
const valueNames = (v?: AstValue): Name[] => {
  if (!v) return [];
  if (v.kind === 'list') return v.items.flatMap(valueNames);
  if (v.kind === 'reference')
    return [v.name, v.variant].filter((n): n is Name => !!n);
  return v.kind === 'name' || v.kind === 'profileName'
    ? [{ text: v.value, range: v.range }]
    : [];
};

function collectSymbols(
  parsed: { file: CompileFile; ast: File }[],
): SymbolEntry[] {
  const result: SymbolEntry[] = [];
  const componentNames = new Set(
    parsed.flatMap(({ ast }) =>
      ast.body
        .filter((n): n is Block => 'body' in n && n.kind === 'component')
        .map((b) => name(b.name)),
    ),
  );
  const builtInTypes = new Set([
    'Text',
    'Number',
    'Bool',
    'Ratio',
    'Icon',
    'Image',
    'Slot',
  ]);
  const add = (
    kind: SymbolEntry['kind'],
    n: Name | undefined,
    file: string,
    declaration: boolean,
  ) => {
    if (n)
      result.push({ kind, name: n.text, file, range: n.range, declaration });
  };
  const value = (
    v: AstValue | undefined,
    file: string,
    ownerProps: Set<string>,
  ) => {
    if (!v) return;
    if (v.kind === 'list')
      return v.items.forEach((item) => value(item, file, ownerProps));
    if (v.kind === 'reference') {
      add('component', v.name, file, false);
      add('variant', v.variant, file, false);
    } else if (v.kind === 'name' && !ownerProps.has(v.value)) {
      add('token', { text: v.value, range: v.range }, file, false);
    }
  };
  const interaction = (node: Node, file: string) => {
    if (node.kind !== 'interaction' || !node.action) return;
    if (
      node.action.kind === 'go' &&
      node.action.target &&
      'name' in node.action.target
    ) {
      add('screen', node.action.target.name, file, false);
      add('variant', node.action.target.variant, file, false);
    } else if (
      node.action.kind === 'state' &&
      node.action.target &&
      'text' in node.action.target
    ) {
      add('state', node.action.target, file, false);
    }
  };
  const element = (block: Block, file: string, ownerProps: Set<string>) => {
    if (!['Stack', 'Row', 'List', 'Space'].includes(name(block.name)))
      add('component', block.name, file, false);
    add('variant', block.variant, file, false);
    for (const property of props(block)) {
      if (property.name.text === 'id' && property.value?.kind === 'name')
        add(
          'id',
          { text: property.value.value, range: property.value.range },
          file,
          true,
        );
      value(property.value, file, ownerProps);
    }
    block.body.forEach((node) => interaction(node, file));
    kids(block, 'element').forEach((child) => element(child, file, ownerProps));
  };
  for (const { file, ast } of parsed) {
    const declarations = ast.body.filter((n): n is Block => 'body' in n);
    for (const block of declarations) {
      if (block.kind === 'profile') add('profile', block.name, file.path, true);
      if (block.kind === 'component') {
        add('component', block.name, file.path, true);
        if (block.base?.name)
          add('component', block.base.name, file.path, false);
        const declarationNodes = kids(block, 'props')[0]?.body ?? [];
        const propNodes = declarationNodes.filter(
          (n): n is import('../parser/ast.js').PropDeclaration =>
            n.kind === 'prop',
        );
        const ownerProps = new Set(propNodes.map((p) => name(p.name)));
        for (const prop of propNodes) {
          if (
            prop.type &&
            componentNames.has(prop.type.name.text) &&
            !builtInTypes.has(prop.type.name.text)
          )
            add('component', prop.type.name, file.path, false);
          if (prop.type?.item && componentNames.has(prop.type.item.text))
            add('component', prop.type.item, file.path, false);
          value(prop.default, file.path, ownerProps);
        }
        for (const variant of kids(block, 'variant')) {
          add('variant', variant.name, file.path, true);
          for (const property of props(variant))
            value(property.value, file.path, ownerProps);
        }
        kids(block, 'element').forEach((root) =>
          element(root, file.path, ownerProps),
        );
      }
      if (block.kind === 'screen') {
        if (block.variant) {
          add('screen', block.name, file.path, false);
          add('variant', block.variant, file.path, true);
        } else add('screen', block.name, file.path, true);
        if (block.base?.name) add('screen', block.base.name, file.path, false);
        const targets = props(block).find(
          (p) => p.name.text === 'targets',
        )?.value;
        for (const target of valueNames(targets))
          add('profile', target, file.path, false);
        kids(block, 'element').forEach((root) =>
          element(root, file.path, new Set()),
        );
        for (const state of kids(block, 'state')) {
          add('state', state.name, file.path, true);
          for (const group of kids(state, 'group')) {
            add('id', group.name, file.path, false);
            for (const property of props(group))
              value(property.value, file.path, new Set());
            group.body.forEach((node) => interaction(node, file.path));
          }
        }
        for (const group of kids(block, 'group')) {
          add('id', group.name, file.path, false);
          for (const property of props(group))
            value(property.value, file.path, new Set());
          group.body.forEach((node) => interaction(node, file.path));
        }
      }
    }
  }
  return result;
}

function collectTokenSymbols(files: CompileFile[]): SymbolEntry[] {
  const result: SymbolEntry[] = [];
  for (const file of files) {
    if (
      (!file.path.includes('/tokens/') && !file.path.startsWith('tokens/')) ||
      !file.path.endsWith('.json')
    )
      continue;
    let data: unknown;
    try {
      data = JSON.parse(file.source);
    } catch {
      continue;
    }
    let cursor = 0;
    const walk = (node: unknown): void => {
      if (!node || typeof node !== 'object' || Array.isArray(node)) return;
      for (const [key, value] of Object.entries(node)) {
        const quotedKey = JSON.stringify(key);
        const keyStart = file.source.indexOf(quotedKey, cursor);
        if (keyStart < 0) continue;
        cursor = keyStart + quotedKey.length;
        if (
          !key.startsWith('$') &&
          value &&
          typeof value === 'object' &&
          '$value' in value
        ) {
          const start = keyStart + 1;
          const end = start + key.length;
          const prefix = file.source.slice(0, start);
          const line = prefix.split('\n').length;
          const column = start - prefix.lastIndexOf('\n');
          result.push({
            kind: 'token',
            name: key,
            file: file.path,
            declaration: true,
            range: {
              file: file.path,
              start: { line, column, offset: start },
              end: { line, column: column + key.length, offset: end },
            },
          });
        }
        walk(value);
      }
    };
    walk(data);
  }
  return result;
}

function diagnostic(
  file: CompileFile,
  range: SourceRange,
  code: string,
  message: string,
  hint: string,
): Diagnostic {
  const lines = file.source.split('\n');
  const sourceLine = (lines[range.start.line - 1] ?? '').replace(/\r$/, '');
  const column = [...sourceLine.slice(0, range.start.column - 1)].length + 1;
  const end =
    range.end.line === range.start.line
      ? range.end.column
      : range.start.column + 1;
  const width = Math.max(
    1,
    [...sourceLine.slice(range.start.column - 1, end - 1)].length,
  );
  return {
    file: file.path,
    line: range.start.line,
    column,
    code,
    severity: 'error',
    message,
    hint,
    frame: renderFrame(
      sourceLine.replaceAll('\t', '→'),
      range.start.line,
      column,
      width,
    ),
    range,
  };
}

function resolveDeclarations(
  parsed: { file: CompileFile; ast: File }[],
  diagnostics: Diagnostic[],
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
          'DAC036',
          `Duplicate ${kind} declaration "${n.text}".`,
          `Rename this declaration; the first is at ${first.range.file}:${first.range.start.line}:${first.range.start.column}.`,
        ),
      );
      return;
    }
    table.set(key, n);
  };
  const allBlocks = parsed.flatMap(({ file, ast }) =>
    ast.body
      .filter((n): n is Block => 'body' in n)
      .map((block) => ({ file, block })),
  );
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
  const componentSource = new Map(
    allBlocks
      .filter(({ block }) => block.kind === 'component')
      .map(({ block }) => [name(block.name), block]),
  );
  const propCache = new Map<string, Set<string>>();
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
    if (block?.base?.name)
      for (const p of getComponentProps(block.base.name.text, visiting))
        names.add(p);
    const propBlock = block ? kids(block, 'props')[0] : undefined;
    for (const p of (propBlock?.body ?? []).filter(
      (n): n is import('../parser/ast.js').PropDeclaration => n.kind === 'prop',
    ))
      names.add(name(p.name));
    propCache.set(component, names);
    return names;
  };
  for (const component of componentSource.keys()) getComponentProps(component);
  const report = (
    file: CompileFile,
    range: SourceRange,
    code: string,
    msg: string,
    hint: string,
  ) => diagnostics.push(diagnostic(file, range, code, msg, hint));
  for (const { file, ast } of parsed) {
    const uses = ast.body.filter((n) => n.kind === 'use');
    if (uses.length > 1)
      report(
        file,
        uses[1]!.range,
        'DAC036',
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
        'DAC036',
        'A file with components or screens must select a design system.',
        'Add one use design-system@version line at the top of this file.',
      );
    for (const b of blocks(ast.body)) {
      if (b.kind === 'profile') {
        if (b.body.some((n) => n.kind === 'interaction'))
          report(
            file,
            b.range,
            'DAC036',
            'Profiles cannot have interactions.',
            'Remove the interaction from this profile.',
          );
        continue;
      }
      if (
        b.kind === 'component' &&
        b.base?.name &&
        !components.has(b.base.name.text)
      )
        report(
          file,
          b.base.name.range,
          'DAC036',
          `Unknown base component "${b.base.name.text}".`,
          'Use a declared component as the base.',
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
            'DAC036',
            `Unknown base screen "${b.base.name.text}".`,
            'Use a declared base screen.',
          );
        if (b.body.some((n) => n.kind === 'interaction'))
          report(
            file,
            b.range,
            'DAC036',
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
        const componentName = name(b.name);
        const isPrimitive = ['Stack', 'Row', 'List', 'Space'].includes(
          componentName,
        );
        if (!isPrimitive && !components.has(componentName)) {
          report(
            file,
            b.name?.range ?? b.range,
            'DAC004',
            `${componentName} is not a component in this design system or your files.`,
            'Use a declared component or declare this component.',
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
          );
        for (const node of b.body) {
          if (node.kind === 'property') {
            if (node.name.text === 'children')
              report(
                file,
                node.name.range,
                'DAC024',
                'Children must be written as elements under the instance, not as a property.',
                'Write each child element on its own indented line.',
              );
            const primitiveProps: Record<string, string[]> = {
              Stack: [
                'gap',
                'padding',
                'align',
                'justify',
                'width',
                'height',
                'scroll',
                'snap',
              ],
              Row: [
                'gap',
                'padding',
                'align',
                'justify',
                'width',
                'height',
                'scroll',
                'snap',
              ],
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
            const valid = isPrimitive
              ? new Set(['id', ...(primitiveProps[componentName] ?? [])])
              : new Set([
                  'id',
                  'width',
                  'height',
                  ...(propCache.get(componentName) ?? []),
                ]);
            if (!valid.has(node.name.text))
              report(
                file,
                node.name.range,
                'DAC005',
                `${componentName} has no property named ${node.name.text}.`,
                'Use a property declared for this element.',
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
                  ? node.action.target.variant!.range
                  : node.action.target.name!.range,
                'DAC010',
                `${screenName} is not a screen in this compilation.`,
                'Declare the screen or choose an existing screen.',
              );
          }
          if (node.kind === 'interaction' && node.action?.kind === 'state') {
            const state =
              node.action.target && 'text' in node.action.target
                ? node.action.target.text
                : '';
            if (
              state &&
              ![...states.keys()].some((s) => s.endsWith(`.${state}`))
            )
              report(
                file,
                node.action.range,
                'DAC036',
                `Unknown state "${state}".`,
                'Use a state declared on the current screen.',
              );
          }
        }
      }
    }
  }
}
const astValue = (v?: AstValue): TemplateValue => {
  if (!v) return { kind: 'none' };
  if (v.kind === 'list') return { kind: 'list', items: v.items.map(astValue) };
  if (v.kind === 'reference')
    return {
      kind: 'component',
      component: name(v.name),
      variant: v.variant?.text ?? null,
    };
  switch (v.kind) {
    case 'string':
      return { kind: 'string', value: v.value };
    case 'number':
      return { kind: 'number', value: Number(v.value) };
    case 'ratio': {
      const [width, height] = v.value.split(':').map(Number);
      return { kind: 'ratio', width: width!, height: height! };
    }
    case 'size': {
      const [width, height] = v.value.split('x').map(Number);
      return { kind: 'size', width: width!, height: height! };
    }
    case 'boolean':
      return { kind: 'bool', value: v.value === 'true' };
    case 'none':
      return { kind: 'none' };
    case 'profileName':
      return {
        kind: 'enum',
        type: 'Profile',
        value: v.value.replace('/', '-'),
      };
    case 'name':
      return { kind: 'token', category: 'spacing', name: v.value };
  }
};
function lower(files: CompileFile[]): CompileResult {
  const diagnostics: Diagnostic[] = [];
  const parsed: { file: CompileFile; ast: File }[] = [];
  for (const file of files) {
    if (file.path.endsWith('.json')) continue;
    const p = parse(file.source, file.path);
    diagnostics.push(...p.diagnostics);
    parsed.push({ file, ast: p.ast });
  }
  const symbols = [...collectSymbols(parsed), ...collectTokenSymbols(files)];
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
  const decls = parsed.flatMap(({ file, ast }) =>
    ast.body
      .filter((n): n is Block => 'body' in n)
      .map((block) => ({ file, block })),
  );
  if (!diagnostics.some((d) => d.severity === 'error'))
    resolveDeclarations(parsed, diagnostics);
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
  const toValue = (v: AstValue | undefined): TemplateValue => astValue(v);
  const template = (
    b: Block,
    prefix: string,
    propsEnv: Set<string>,
  ): TemplateElement => {
    const type = name(b.name);
    const isPrimitive = ['Stack', 'Row', 'List', 'Space'].includes(type);
    const local = nameFromElement(b, prefix);
    const ownProps: Record<
      string,
      { value: TemplateValue; span: SourceRange }
    > = {};
    const interactions: Interaction[] = [];
    const children: (TemplateElement | { kind: 'slot'; span: SourceRange })[] =
      [];
    for (const node of b.body) {
      if (node.kind === 'property') {
        if (node.name.text === 'id') continue;
        ownProps[node.name.text] = {
          value: toValue(node.value),
          span: node.range,
        };
      } else if (node.kind === 'interaction') {
        const interaction = lowerInteraction(node);
        if (interaction) interactions.push(interaction);
      } else if (node.kind === 'children')
        children.push({ kind: 'slot', span: node.range });
      else if (node.kind === 'element')
        children.push(
          template(
            node,
            `${local}/${name(node.name)}[${children.filter((c) => 'localId' in c && c.type === name(node.name)).length + 1}]`,
            propsEnv,
          ),
        );
    }
    for (const p of Object.values(ownProps))
      if (p.value.kind === 'token' && propsEnv.has(p.value.name))
        p.value = { kind: 'prop', name: p.value.name };
    return {
      localId: local,
      kind: isPrimitive
        ? 'primitive'
        : nativeNames.has(type)
          ? 'native'
          : 'composed',
      type,
      variant: b.variant?.text ?? null,
      props: ownProps,
      interactions,
      children,
      span: b.range,
    };
  };
  const nameFromElement = (b: Block, prefix: string) => {
    const id = props(b).find((p) => p.name.text === 'id')?.value;
    const segment = id?.kind === 'name' ? id.value : `${name(b.name)}[1]`;
    return prefix ? `${prefix}/${segment}` : segment;
  };
  const orderedDecls = [...decls].sort((a, b) => {
    const order = { profile: 0, component: 1, screen: 2 };
    return (
      (order[a.block.kind as keyof typeof order] ?? 3) -
      (order[b.block.kind as keyof typeof order] ?? 3)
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
        props(safe ?? b).map((p) => [p.name.text, Number(raw(p.value) || 0)]),
      );
      profiles.push({
        name: name(b.name),
        platform: raw(get('platform')) as Profile['platform'],
        viewport: { width: w!, height: h! },
        density: Number(raw(get('density')) || 0),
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
          (n): n is import('../parser/ast.js').PropDeclaration =>
            n.kind === 'prop',
        ) ?? [];
      const variants: VariantDecl[] = kids(b, 'variant').map((v) => {
        const vals: VariantDecl['values'] = {};
        for (const p of props(v))
          vals[p.name.text] = {
            value: astValue(p.value) as unknown as LiteralValue,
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
          type:
            p.type?.name.text === 'Text'
              ? { kind: 'text' }
              : p.type?.name.text === 'Number'
                ? { kind: 'number' }
                : p.type?.name.text === 'Bool'
                  ? { kind: 'bool' }
                  : p.type?.name.text === 'Ratio'
                    ? { kind: 'ratio' }
                    : p.type?.name.text === 'Icon'
                      ? { kind: 'icon' }
                      : p.type?.name.text === 'Image'
                        ? { kind: 'image' }
                        : p.type?.name.text === 'Slot'
                          ? { kind: 'ds', name: 'Slot' }
                          : { kind: 'ds', name: name(p.type?.name) },
          default: p.default
            ? (astValue(p.default) as unknown as LiteralValue)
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
      const elements: Element[] = elBlocks.map((el, i) => {
        const componentName = name(el.name);
        const ordinal =
          elBlocks
            .slice(0, i)
            .filter((prev) => name(prev.name) === componentName).length + 1;
        const pin = props(el).find((p) => p.name.text === 'id')?.value;
        const elementId =
          pin?.kind === 'name'
            ? `${screenBase}:${pin.value}`
            : `${screenBase}:${componentName}[${ordinal}]`;
        const te = template(el, elementId, new Set());
        return expand(te, components, componentRoots, elementId, screenBase);
      });
      const states: IRState[] = kids(b, 'state').map((st) => {
        const lowered = lowerOverrides(
          kids(st, 'group'),
          screenBase,
          elements,
          files,
          diagnostics,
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
            'DAC036',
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
    return {
      diagnostics: [
        ...diagnostics,
        ...semanticDiagnostic(
          files[0]?.source ?? '',
          files[0]?.path ?? '<input>',
          String(e),
        ),
      ],
      symbols,
    };
  }
}
function expand(
  t: TemplateElement,
  components: Component[],
  roots: Map<string, TemplateElement>,
  id: string,
  screenBase: string,
): Element {
  return materialize(t, id, components, roots, undefined, {}, screenBase, true);
}

function resolveComponentInheritance(
  components: Component[],
  diagnostics: Diagnostic[],
  files: CompileFile[],
) {
  const byName = new Map(components.map((c) => [c.name, c]));
  for (const component of components) {
    if (!component.extends) continue;
    const base = byName.get(component.extends);
    if (!base) continue;
    if (base.extends) {
      const file =
        files.find((f) => f.path === component.span.file) ?? files[0];
      if (file)
        diagnostics.push(
          diagnostic(
            file,
            component.span,
            'DAC013',
            `${component.name} extends ${base.name}, which already extends ${base.extends}; extend the base component directly.`,
            `Replace ${base.name} with ${base.extends} after extends.`,
          ),
        );
      continue;
    }
    const ownProps = component.props;
    const inheritedProps: Component['props'] = base.props.map((p) => ({
      ...p,
      inheritedFrom: base.name,
    }));
    for (const own of ownProps) {
      const index = inheritedProps.findIndex((p) => p.name === own.name);
      if (index < 0) inheritedProps.push(own);
      else inheritedProps[index] = { ...own, inheritedFrom: base.name };
    }
    const inheritedVariants: Component['variants'] = base.variants.map((v) => ({
      ...v,
      inheritedFrom: base.name,
    }));
    for (const own of component.variants) {
      const index = inheritedVariants.findIndex((v) => v.name === own.name);
      if (index < 0) inheritedVariants.push(own);
      else {
        const file =
          files.find((f) => f.path === component.span.file) ?? files[0];
        if (file)
          diagnostics.push(
            diagnostic(
              file,
              own.span,
              'DAC016',
              `${component.name} redeclares inherited variant ${own.name}.`,
              'Choose a different variant name.',
            ),
          );
      }
    }
    if (base.native && component.root) {
      const file =
        files.find((f) => f.path === component.root!.span.file) ?? files[0];
      if (file)
        diagnostics.push(
          diagnostic(
            file,
            component.root.span,
            'DAC019',
            `${component.name} inherits native behavior from ${base.name} and cannot have a root.`,
            'Remove the root element.',
          ),
        );
    }
    component.props = inheritedProps;
    component.variants = inheritedVariants;
    component.slot ??= base.slot;
    component.root = base.native ? null : (component.root ?? base.root);
    component.native = base.native;
  }
}

function elementById(elements: Element[], id: string): Element | undefined {
  for (const element of elements) {
    if (element.id === id) return element;
    const nested = elementById(element.children, id);
    if (nested) return nested;
  }
}

function replaceElement(
  elements: Element[],
  id: string,
  replacement: Element,
): Element[] {
  return elements.map((element) =>
    element.id === id
      ? replacement
      : {
          ...element,
          children: replaceElement(element.children, id, replacement),
        },
  );
}

function lowerOverrides(
  groups: Block[],
  screenBase: string,
  initialElements: Element[],
  files: CompileFile[],
  diagnostics: Diagnostic[],
  missingCode = 'DAC011',
  missingVariant?: string,
): {
  overrides: Override[];
  effects: { target: string; element: Element }[];
  elements: Element[];
} {
  const overrides: Override[] = [];
  const effects: { target: string; element: Element }[] = [];
  let elements = initialElements;
  const used = new Set<string>();
  for (const group of groups) {
    if (!group.name) continue;
    const target = `${screenBase}:${group.name.text}`;
    const source =
      files.find((file) => file.path === group.name!.range.file) ?? files[0];
    const previous = used.has(target);
    used.add(target);
    if (previous && source)
      diagnostics.push(
        diagnostic(
          source,
          group.name.range,
          'DAC036',
          `The id ${group.name.text} is targeted more than once in this block.`,
          'Keep one override group for this id.',
        ),
      );
    const original = elementById(elements, target);
    if (!original) {
      if (source)
        diagnostics.push(
          diagnostic(
            source,
            group.name.range,
            missingCode,
            missingVariant
              ? `State inherited by ${missingVariant} needs id ${group.name.text}, which its replacement tree lacks.`
              : `Cannot find an element with explicit id ${group.name.text} on screen ${screenBase}.`,
            'Target an id: pin written on this screen.',
          ),
        );
      continue;
    }
    const overrideProps: Record<string, IRProperty> = {};
    const overrideInteractions: Interaction[] = [];
    for (const node of group.body) {
      if (node.kind === 'property') {
        if (node.name.text === 'id') {
          if (source)
            diagnostics.push(
              diagnostic(
                source,
                node.name.range,
                'DAC036',
                'An id cannot be changed in a state or screen variant.',
                'Remove id from this override group.',
              ),
            );
          continue;
        }
        overrideProps[node.name.text] = {
          value: astValue(node.value) as IRProperty['value'],
          from: 'override',
          span: node.range,
        };
      } else {
        const interaction = lowerInteraction(node);
        if (interaction) overrideInteractions.push(interaction);
      }
    }
    const patched: Element = {
      ...original,
      props: { ...original.props, ...overrideProps },
      interactions: [
        ...original.interactions.filter(
          (current) =>
            !overrideInteractions.some(
              (next) => next.trigger === current.trigger,
            ),
        ),
        ...overrideInteractions,
      ],
    };
    overrides.push({
      target,
      props: overrideProps,
      interactions: overrideInteractions,
      span: group.range,
    });
    effects.push({ target, element: patched });
    elements = replaceElement(elements, target, patched);
  }
  return { overrides, effects, elements };
}

function materialize(
  t: TemplateElement,
  id: string,
  components: Component[],
  roots: Map<string, TemplateElement>,
  projection?: { ownerId: string; elements: TemplateElement[] },
  inheritedValues: Record<string, IRProperty> = {},
  screenBase = '',
  sourceContext = false,
): Element {
  const component = components.find((c) => c.name === t.type);
  const kind =
    t.kind === 'primitive'
      ? 'primitive'
      : component?.native
        ? 'native'
        : 'composed';
  const properties: Record<string, IRProperty> = {};
  const put = (
    key: string,
    value: IRProperty['value'],
    from: IRProperty['from'],
    span: SourceRange,
  ) => {
    properties[key] = { value, from, span };
  };
  for (const [key, prop] of Object.entries(t.props)) {
    if (prop.value.kind === 'prop') {
      const inherited = inheritedValues[prop.value.name];
      put(
        key,
        inherited?.value ?? { kind: 'none' },
        inherited?.from ?? 'default',
        inherited?.span ?? prop.span,
      );
      continue;
    }
    put(key, prop.value as IRProperty['value'], 'instance', prop.span);
  }
  if (component) {
    const variant = component.variants.find((v) => v.name === t.variant);
    for (const declaration of component.props) {
      const variantValue = variant?.values[declaration.name];
      const instanceValue = t.props[declaration.name];
      const resolvedInstance =
        instanceValue?.value.kind === 'prop'
          ? inheritedValues[instanceValue.value.name]
          : undefined;
      const selected = instanceValue
        ? resolvedInstance
          ? {
              value: resolvedInstance.value,
              span: resolvedInstance.span,
              from: resolvedInstance.from,
            }
          : {
              value: instanceValue.value,
              span: instanceValue.span,
              from: 'instance' as const,
            }
        : variantValue
          ? {
              value: variantValue.value,
              span: variantValue.span,
              from: 'variant' as const,
            }
          : declaration.default !== null
            ? {
                value: declaration.default,
                span: declaration.span,
                from: 'default' as const,
              }
            : {
                value: { kind: 'none' as const },
                span: declaration.span,
                from: 'default' as const,
              };
      put(
        declaration.name,
        selected.value as IRProperty['value'],
        selected.from,
        selected.span,
      );
    }
  }
  const children: Element[] = [];
  const ownTemplates = t.children.filter(
    (c): c is TemplateElement => 'localId' in c,
  );
  const addOwn = (
    child: TemplateElement,
    parentId: string,
    env: Record<string, IRProperty> = {},
  ) => {
    const segment = child.localId.split('/').at(-1) ?? `${child.type}[1]`;
    const childId =
      sourceContext && /^[a-z]/.test(segment)
        ? `${screenBase}:${segment}`
        : `${parentId}/${segment}`;
    children.push(
      materialize(
        child,
        childId,
        components,
        roots,
        undefined,
        env,
        screenBase,
        sourceContext,
      ),
    );
  };
  if (kind === 'composed' && component) {
    const root = roots.get(component.name);
    if (root) {
      const projected = ownTemplates.length
        ? { ownerId: id, elements: ownTemplates }
        : projection;
      const rootSegment = root.localId.split('/').at(-1) ?? `${root.type}[1]`;
      children.push(
        materialize(
          root,
          `${id}/${rootSegment}`,
          components,
          roots,
          projected,
          properties,
          screenBase,
          false,
        ),
      );
    }
  } else if (kind === 'native') {
    const nativeChildren = ownTemplates.length
      ? ownTemplates
      : (projection?.elements ?? []);
    nativeChildren.forEach((child, index) => {
      const owner = ownTemplates.length ? id : projection!.ownerId;
      const siblingCount =
        nativeChildren.slice(0, index).filter((s) => s.type === child.type)
          .length + 1;
      const segment = child.localId.split('/').at(-1) ?? `${child.type}[1]`;
      const childId =
        sourceContext && /^[a-z]/.test(segment)
          ? `${screenBase}:${segment}`
          : `${owner}/children/${child.type}[${siblingCount}]`;
      children.push(
        materialize(
          child,
          childId,
          components,
          roots,
          undefined,
          ownTemplates.length ? inheritedValues : {},
          screenBase,
          sourceContext,
        ),
      );
    });
  } else {
    for (const child of t.children) {
      if ('localId' in child) {
        addOwn(child, id, inheritedValues);
      } else if (projection) {
        projection.elements.forEach((slotChild, index) => {
          const siblingCount =
            projection.elements
              .slice(0, index)
              .filter((s) => s.type === slotChild.type).length + 1;
          children.push(
            materialize(
              slotChild,
              `${projection.ownerId}/children/${slotChild.type}[${siblingCount}]`,
              components,
              roots,
              undefined,
              {},
              screenBase,
              true,
            ),
          );
        });
      }
    }
  }
  return {
    id,
    kind,
    type: t.type,
    variant: t.variant,
    props: properties,
    interactions: t.interactions,
    children,
    span: t.span,
  };
}
function semanticDiagnostic(
  source: string,
  file: string,
  message: string,
): Diagnostic[] {
  const line = 1;
  const range: SourceRange = {
    file,
    start: { line, column: 1, offset: 0 },
    end: { line, column: 1, offset: 0 },
  };
  return [
    {
      file,
      line,
      column: 1,
      code: 'DAC036',
      severity: 'error',
      message,
      hint: 'Fix the reported declaration or property.',
      frame: '',
      range,
    },
  ];
}
export function compile(files: CompileFile[]): CompileResult {
  return lower(files);
}
