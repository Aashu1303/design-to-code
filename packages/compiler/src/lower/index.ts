import { parse } from '../parser/index.js';
import type {
  Block,
  File,
  Name,
  Property as AstProperty,
  Value as AstValue,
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
  const declaration = (
    kind: SymbolEntry['kind'],
    n: Name | undefined,
    file: string,
  ) => {
    if (n)
      symbols.push({
        kind,
        name: n.text,
        file,
        range: n.range,
        declaration: true,
      });
  };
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
  for (const { file, block: b } of decls) {
    if (b.kind === 'profile') {
      declaration('profile', b.name, file.path);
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
      declaration('component', b.name, file.path);
      const propBlock = kids(b, 'props')[0];
      const ps =
        propBlock?.body.filter(
          (n): n is import('../parser/ast.js').PropDeclaration =>
            n.kind === 'prop',
        ) ?? [];
      const variants: VariantDecl[] = kids(b, 'variant').map((v) => {
        declaration('variant', v.name, file.path);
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
      declaration('screen', b.name, file.path);
      const target = props(b).find((p) => p.name.text === 'targets')?.value;
      const targets =
        target?.kind === 'list'
          ? target.items.map((i) => ('value' in i ? i.value : ''))
          : [];
      for (const t of targets)
        symbols.push({
          kind: 'profile',
          name: t,
          file: file.path,
          range: target!.range,
          declaration: false,
        });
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
        declaration('state', st.name, file.path);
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
