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
  symbols: SymbolEntry[],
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
    symbols.push({
      kind,
      name: n.text,
      file,
      range: n.range,
      declaration: true,
    });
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
  const componentProps = new Map(
    allBlocks
      .filter(({ block }) => block.kind === 'component')
      .map(({ block }) => [
        name(block.name),
        new Set(
          (kids(block, 'props')[0]?.body ?? [])
            .filter(
              (n): n is import('../parser/ast.js').PropDeclaration =>
                n.kind === 'prop',
            )
            .map((p) => name(p.name)),
        ),
      ]),
  );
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
          else
            symbols.push({
              kind: 'profile',
              name: n.text,
              file: file.path,
              range: n.range,
              declaration: false,
            });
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
                  ...(componentProps.get(componentName) ?? []),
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
            else if (targetName)
              symbols.push({
                kind: 'screen',
                name: screenName,
                file: file.path,
                range: node.action.target.name!.range,
                declaration: false,
              });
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
            else if (state)
              symbols.push({
                kind: 'state',
                name: state,
                file: file.path,
                range: node.action.range,
                declaration: false,
              });
          }
        }
      }
    }
    const lowerSymbols = new Set([
      ...components.keys(),
      ...[...declared.values()].flatMap((m) => [...m.keys()]),
    ]);
    for (const block of blocks(ast.body)) {
      if (block.kind !== 'element') continue;
      for (const property of props(block))
        for (const n of valueNames(property.value)) {
          if (lowerSymbols.has(n.text)) continue;
          symbols.push({
            kind: 'token',
            name: n.text,
            file: file.path,
            range: n.range,
            declaration: false,
          });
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
  const symbols: SymbolEntry[] = [];
  for (const file of files) {
    const p = parse(file.source, file.path);
    diagnostics.push(...p.diagnostics);
    parsed.push({ file, ast: p.ast });
  }
  const decls = parsed.flatMap(({ file, ast }) =>
    ast.body
      .filter((n): n is Block => 'body' in n)
      .map((block) => ({ file, block })),
  );
  if (!diagnostics.some((d) => d.severity === 'error'))
    resolveDeclarations(parsed, diagnostics, symbols);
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
  const componentRoots = new Map<string, Block>();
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
      } else if (node.kind === 'interaction' && node.event && node.action) {
        const a = node.action;
        interactions.push({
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
                        ? (a.target.name?.text ?? '')
                        : '',
                    presentation: (a.presentation?.text ?? 'push') as
                      'push' | 'sheet' | 'modal',
                  },
          span: node.range,
        });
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
    return `${prefix}/${id?.kind === 'name' ? id.value : `${name(b.name)}[1]`}`;
  };
  for (const { block: b } of decls) {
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
      if (root) componentRoots.set(name(b.name), root);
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
          ? template(root, name(b.name), new Set(ps.map((p) => name(p.name))))
          : null,
        span: b.range,
      };
      components.push(ir);
    } else if (b.kind === 'screen') {
      const target = props(b).find((p) => p.name.text === 'targets')?.value;
      const targets =
        target?.kind === 'list'
          ? target.items.map((i) => ('value' in i ? i.value : ''))
          : [];
      const elBlocks = kids(b, 'element');
      const elements: Element[] = elBlocks.map((el, i) => {
        const te = template(
          el,
          `${name(b.name)}:${name(el.name)}[${i + 1}]`,
          new Set(),
        );
        return expand(
          te,
          components,
          componentRoots,
          `${name(b.name)}:${name(el.name)}[${i + 1}]`,
        );
      });
      const states = kids(b, 'state').map((st) => {
        return {
          name: name(st.name),
          overrides: [],
          effects: [],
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
  cs: Component[],
  roots: Map<string, Block>,
  id: string,
): Element {
  void roots;
  const component = cs.find((c) => c.name === t.type);
  const kind =
    t.kind === 'primitive'
      ? 'primitive'
      : component?.native
        ? 'native'
        : 'composed';
  const props: Record<string, IRProperty> = {};
  for (const [k, p] of Object.entries(t.props))
    props[k] = {
      value: (p.value.kind === 'prop'
        ? { kind: 'none' }
        : p.value) as unknown as IRProperty['value'],
      from: 'instance',
      span: p.span,
    };
  const children = t.children
    .filter((c): c is TemplateElement => 'localId' in c)
    .map((c, i) => expand(c, cs, roots, `${id}/${c.type}[${i + 1}]`));
  return {
    id,
    kind,
    type: t.type,
    variant: t.variant,
    props,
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
