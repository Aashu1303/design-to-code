import { readFileSync, readdirSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { compile } from '@dac/compiler';
import type { LibraryApi } from './library.js';
import { buildBundle } from './index.js';
import { buildFrames, buildLibraryFrames, type FrameApi } from './frames.js';

const root = new URL('../../../fixtures/listing/', import.meta.url);
const files = ['ds', 'screens'].flatMap((dir) =>
  readdirSync(new URL(dir, root), { recursive: true })
    .filter(
      (name): name is string =>
        typeof name === 'string' && /\.(dac|json)$/.test(name),
    )
    .map((name) => ({
      path: `${dir}/${name}`,
      source: readFileSync(new URL(`${dir}/${name}`, root), 'utf8'),
    })),
);
const compiled = compile(files);
if (!compiled.project || !compiled.figmaMapping)
  throw new Error(JSON.stringify(compiled.diagnostics));
const bundle = buildBundle(compiled.project, compiled.figmaMapping);
class FakeNode {
  name = '';
  type: 'FRAME' | 'TEXT' | 'INSTANCE' | 'SLOT' = 'FRAME';
  componentPropertyReferences: Record<string, string> | null = null;
  failAppend = false;
  findAll(predicate: (node: FakeNode) => boolean): FakeNode[] {
    return this.children.flatMap((node) => [
      ...(predicate(node) ? [node] : []),
      ...node.findAll(predicate),
    ]);
  }
  findOne(predicate: (node: FakeNode) => boolean) {
    return this.findAll(predicate)[0] ?? null;
  }
  children: FakeNode[] = [];
  parent?: FakeNode;
  width = 100;
  height = 100;
  data: Record<string, string> = {};
  bindings: Record<string, string> = {};
  layoutMode = 'NONE';
  horizontal = 'FIXED';
  vertical = 'FIXED';
  appendChild(child: FakeNode) {
    if (this.failAppend) throw new Error('Rejected placement');
    const check = (node: FakeNode, editable = false): void => {
      editable ||= node.type === 'SLOT';
      if (node.type === 'INSTANCE' && !editable)
        throw new Error('Cannot append inside instance');
      if (node.parent) check(node.parent, editable);
    };
    check(this);
    if (child.parent)
      child.parent.children = child.parent.children.filter(
        (node) => node !== child,
      );
    child.parent = this;
    this.children.push(child);
  }
  resize(width: number, height: number) {
    if (width <= 0 || height <= 0) throw new Error('Invalid size');
    this.width = width;
    this.height = height;
    if (this.layoutMode !== 'NONE') {
      this.horizontal = 'FIXED';
      this.vertical = 'FIXED';
    }
  }
  get removed() {
    return removedNodes.has(this);
  }
  remove() {
    removedNodes.add(this);
    if (this.parent)
      this.parent.children = this.parent.children.filter(
        (child) => child !== this,
      );
    delete this.parent;
  }
  setPluginData(key: string, value: string) {
    this.data[key] = value;
  }
  getPluginData(key: string) {
    return this.data[key] ?? '';
  }
  setBoundVariable(field: string, variable: Variable) {
    const fields = [
      'width',
      'height',
      'itemSpacing',
      'paddingTop',
      'paddingBottom',
      'paddingLeft',
      'paddingRight',
      'cornerRadius',
    ];
    if (!fields.includes(field) || variable.resolvedType !== 'FLOAT')
      throw new Error('Invalid numeric variable binding');
    this.bindings[field] = variable.name;
  }
  set layoutSizingHorizontal(value: string) {
    this.checkSizing(value);
    this.horizontal = value;
  }
  get layoutSizingHorizontal() {
    return this.horizontal;
  }
  set layoutSizingVertical(value: string) {
    this.checkSizing(value);
    this.vertical = value;
  }
  get layoutSizingVertical() {
    return this.vertical;
  }
  checkSizing(value: string) {
    if (value === 'FILL' && (!this.parent || this.parent.layoutMode === 'NONE'))
      throw new Error('FILL before append or without auto layout');
    if (
      value === 'HUG' &&
      this.layoutMode === 'NONE' &&
      this.parent?.layoutMode === 'NONE'
    )
      throw new Error('HUG without auto layout');
  }
}
const removedNodes = new WeakSet<FakeNode>();
function fake() {
  const page = new FakeNode();
  const api = {
    createFrame: () => new FakeNode(),
    createText: () =>
      new Proxy(Object.assign(new FakeNode(), { type: 'TEXT' }), {
        set(target, key, value) {
          if (key === 'characters' && !('fontName' in target))
            throw new Error('Set fontName before characters');
          return Reflect.set(target, key, value);
        },
      }),
    variables: {
      setBoundVariableForPaint: (
        paint: SolidPaint,
        field: string,
        variable: Variable,
      ) => {
        if (field !== 'color' || variable.resolvedType !== 'COLOR')
          throw new Error('Invalid paint variable binding');
        return { ...paint, boundVariables: { [field]: variable.name } };
      },
    },
  };
  return { page, api: api as unknown as FrameApi };
}
function flatten(nodes: FakeNode[]): FakeNode[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children)]);
}
function snapshot(node: FakeNode): unknown {
  const { parent: _parent, children, data, bindings, ...props } = node;
  void _parent;
  delete (props as Partial<FakeNode>).componentPropertyReferences;
  delete (props as Partial<FakeNode>).failAppend;
  return {
    ...props,
    ...(Object.keys(data).length ? { data } : {}),
    ...(Object.keys(bindings).length ? { bindings } : {}),
    ...(children.length ? { children: children.map(snapshot) } : {}),
  };
}
test('ListingDetail creates a stable auto layout tree on all three profiles', () => {
  const { page, api } = fake();
  const report = buildFrames(api, page as unknown as PageNode, bundle, [
    'ListingDetail',
  ]);
  expect(report.frames).toHaveLength(3);
  for (const [index, frame] of page.children.entries()) {
    const profile = bundle.ir.profiles[index]!;
    expect(frame).toMatchObject({
      width: profile.viewport.width,
      height: profile.viewport.height,
      paddingTop: profile.safeArea.top,
      paddingBottom: profile.safeArea.bottom,
      paddingLeft: profile.safeArea.leading,
      paddingRight: profile.safeArea.trailing,
      horizontal: 'FIXED',
      vertical: 'FIXED',
    });
  }
  const nodes = flatten(page.children);
  expect(
    nodes.filter((n) => n.getPluginData('dacPlaceholder') === 'true').length,
  ).toBeGreaterThan(0);
  expect(nodes.some((n) => n.type === 'TEXT')).toBe(true);
  expect(
    nodes.some(
      (n) => 'overflowDirection' in n && n.overflowDirection === 'VERTICAL',
    ),
  ).toBe(true);
  expect(page.children.map(snapshot)).toMatchSnapshot();
});
test('numeric tokens fall back to light IR values and compatible local variables bind', () => {
  const source = structuredClone(bundle);
  source.ir.tokens = [
    {
      path: 'spacing.md',
      type: 'dimension',
      values: {
        light: { value: 2, unit: 'rem' },
        dark: { value: 4, unit: 'px' },
      },
    },
    { path: 'radius.md', type: 'number', values: { light: 8, dark: 9 } },
    {
      path: 'color.surface',
      type: 'color',
      values: {
        light: { colorSpace: 'srgb', components: [1, 0, 0], alpha: 0.5 },
        dark: { colorSpace: 'srgb', components: [0, 0, 0] },
      },
    },
  ];
  const el = source.ir.screens[0]!.elements[0]!;
  const prop = (value: import('@dac/compiler').ir.Value) => ({
    value,
    from: 'instance' as const,
    span: el.span,
  });
  el.props = {
    gap: prop({ kind: 'token', category: 'spacing', name: 'md' }),
    padding: prop({ kind: 'token', category: 'spacing', name: 'md' }),
    radius: prop({ kind: 'token', category: 'radius', name: 'md' }),
    background: prop({ kind: 'token', category: 'color', name: 'surface' }),
    width: prop({ kind: 'enum', type: 'Sizing', value: 'fill' }),
  };
  el.children = [];
  const variables = [
    { name: 'spacing/md', resolvedType: 'FLOAT' },
    { name: 'color.surface', resolvedType: 'COLOR' },
    { name: 'radius.md', resolvedType: 'COLOR' },
  ] as Variable[];
  const { page, api } = fake();
  const report = buildFrames(
    api,
    page as unknown as PageNode,
    source,
    [source.ir.screens[0]!.name],
    variables,
  );
  const built = page.children[0]!.children[0]!;
  expect(built).toMatchObject({
    itemSpacing: 32,
    paddingTop: 32,
    paddingRight: 32,
    paddingBottom: 32,
    paddingLeft: 32,
    cornerRadius: 8,
    horizontal: 'FILL',
    bindings: { itemSpacing: 'spacing/md', paddingTop: 'spacing/md' },
    fills: [
      {
        color: { r: 1, g: 0, b: 0 },
        opacity: 0.5,
        boundVariables: { color: 'color.surface' },
      },
    ],
  });
  expect(built.bindings).not.toHaveProperty('cornerRadius');
  expect(report.bound).toEqual(['color.surface', 'spacing/md']);
});
test('Row spacers, List dividers, fixed sizes, clip and empty component refs', () => {
  const source = structuredClone(bundle);
  const base = source.ir.screens[0]!.elements[0]!;
  const prop = (value: import('@dac/compiler').ir.Value) => ({
    value,
    from: 'instance' as const,
    span: base.span,
  });
  const el = (
    type: string,
    props: typeof base.props = {},
    children: typeof base.children = [],
  ) => ({
    ...structuredClone(base),
    kind: 'primitive' as const,
    type,
    props,
    children,
  });
  source.ir.tokens = [
    { path: 'spacing.sm', type: 'number', values: { light: 12, dark: 24 } },
  ];
  const size = prop({ kind: 'token', category: 'spacing', name: 'sm' });
  const kw = (value: string) => prop({ kind: 'enum', type: 'Layout', value });
  const row = el(
    'Row',
    { align: kw('end'), justify: kw('between'), width: size },
    [el('Space', { size })],
  );
  const list = el(
    'List',
    { divider: prop({ kind: 'bool', value: true }), overflow: kw('clip') },
    [row, row],
  );
  const empty = el('List', {
    empty: prop({
      kind: 'component',
      component: 'Button',
      variant: null,
      element: { ...base, children: [] },
    }),
  });
  source.ir.screens[0]!.elements = [list, empty];
  const { page, api } = fake();
  buildFrames(api, page as unknown as PageNode, source, [
    source.ir.screens[0]!.name,
  ]);
  const built = page.children[0]!.children[0]!;
  expect(built).toMatchObject({ clipsContent: true });
  expect(built.children.map((n) => n.name.split(' · ')[0])).toEqual([
    'Row',
    'Divider',
    'Row',
  ]);
  expect(built.children[0]).toMatchObject({
    layoutMode: 'HORIZONTAL',
    width: 12,
    primaryAxisAlignItems: 'SPACE_BETWEEN',
    counterAxisAlignItems: 'MAX',
  });
  expect(built.children[0]!.children[0]).toMatchObject({
    width: 12,
    height: 1,
  });
  expect(page.children[0]!.children[1]!.children).toHaveLength(1);
});

test.each([
  ['width', undefined, 'FIXED', 'HUG'],
  ['height', undefined, 'HUG', 'FIXED'],
  ['height', 'fill', 'FILL', 'FIXED'],
  ['width', 'fill', 'FIXED', 'FILL'],
] as const)(
  'a %s token preserves the other axis sizing (%s)',
  (dimension, otherValue, horizontal, vertical) => {
    const source = structuredClone(bundle);
    const base = source.ir.screens[0]!.elements[0]!;
    const prop = (value: import('@dac/compiler').ir.Value) => ({
      value,
      from: 'instance' as const,
      span: base.span,
    });
    source.ir.tokens = [
      { path: 'size.fixed', type: 'number', values: { light: 120, dark: 240 } },
    ];
    const other = dimension === 'width' ? 'height' : 'width';
    source.ir.screens[0]!.elements = [
      {
        ...base,
        kind: 'primitive',
        type: 'Stack',
        children: [],
        props: {
          [dimension]: prop({ kind: 'token', category: 'size', name: 'fixed' }),
          ...(otherValue
            ? {
                [other]: prop({
                  kind: 'enum',
                  type: 'Sizing',
                  value: otherValue,
                }),
              }
            : {}),
        },
      },
    ];
    const { page, api } = fake();
    buildFrames(api, page as unknown as PageNode, source, [
      source.ir.screens[0]!.name,
    ]);
    expect(page.children[0]!.children[0]).toMatchObject({
      [dimension]: 120,
      horizontal,
      vertical,
    });
  },
);

test('failure after a completed profile removes all newly created nodes and preserves existing content', () => {
  const { page, api } = fake();
  const existing = new FakeNode();
  page.appendChild(existing);
  const created: FakeNode[] = [];
  const createFrame = api.createFrame;
  api.createFrame = () => {
    const node = createFrame();
    created.push(node as unknown as FakeNode);
    const resize = node.resize.bind(node);
    node.resize = (width, height) => {
      if (page.children.length === 3) throw new Error('Figma failure');
      resize(width, height);
    };
    return node;
  };
  expect(() =>
    buildFrames(api, page as unknown as PageNode, bundle, ['ListingDetail']),
  ).toThrow('Figma failure');
  expect(page.children).toEqual([existing]);
  expect(created.every((node) => node.removed)).toBe(true);
  expect(existing.removed).toBe(false);
});

test.each(['horizontal', 'vertical', 'overflow'] as const)(
  'warns about %s scrolling on a hug axis but not a constrained axis',
  (direction) => {
    const source = structuredClone(bundle);
    const base = source.ir.screens[0]!.elements[0]!;
    const prop = (value: import('@dac/compiler').ir.Value) => ({
      value,
      from: 'instance' as const,
      span: base.span,
    });
    const scroll = {
      ...base,
      kind: 'primitive' as const,
      type: 'Stack',
      children: [],
      props: {
        [direction === 'overflow' ? 'overflow' : 'scroll']: prop({
          kind: 'enum',
          type: 'Scroll',
          value: direction === 'overflow' ? 'scroll' : direction,
        }),
      },
    };
    source.ir.screens[0]!.elements = [scroll];
    let target = fake();
    const report = buildFrames(
      target.api,
      target.page as unknown as PageNode,
      source,
      [source.ir.screens[0]!.name],
    );
    expect(report.warnings).toEqual([
      expect.stringContaining('scroll axis hugs content'),
    ]);
    scroll.props[direction === 'horizontal' ? 'width' : 'height'] = prop({
      kind: 'enum',
      type: 'Sizing',
      value: 'fill',
    });
    target = fake();
    expect(
      buildFrames(target.api, target.page as unknown as PageNode, source, [
        source.ir.screens[0]!.name,
      ]).warnings,
    ).toEqual([]);
  },
);

test('text color tokens do not paint the native placeholder background', () => {
  const source = structuredClone(bundle);
  const base = source.ir.screens[0]!.elements[0]!;
  base.kind = 'native';
  base.children = [];
  base.props = {
    color: {
      value: { kind: 'token', category: 'color', name: 'border' },
      from: 'instance',
      span: base.span,
    },
  };
  const { page, api } = fake();
  buildFrames(api, page as unknown as PageNode, source, [
    source.ir.screens[0]!.name,
  ]);
  expect(page.children[0]!.children[0]).toMatchObject({ fills: [] });
});

test('fake API rejects text before font assignment and invalid variable bindings', () => {
  const { api } = fake();
  const text = api.createText();
  expect(() => {
    text.characters = 'before font';
  }).toThrow('fontName');
  text.fontName = { family: 'Inter', style: 'Regular' };
  text.characters = 'after font';
  const frame = api.createFrame();
  expect(() =>
    frame.setBoundVariable('width', { resolvedType: 'COLOR' } as Variable),
  ).toThrow('Invalid numeric');
  expect(() =>
    frame.setBoundVariable('opacity', { resolvedType: 'FLOAT' } as Variable),
  ).toThrow('Invalid numeric');
  expect(() =>
    api.variables.setBoundVariableForPaint(
      { type: 'SOLID', color: { r: 0, g: 0, b: 0 } },
      'color',
      { resolvedType: 'FLOAT' } as Variable,
    ),
  ).toThrow('Invalid paint');
});

const mixedFont = Symbol('mixed');
const libraryFont = { family: 'Library Sans', style: 'Medium' };
class FakeInstance extends FakeNode {
  override type = 'INSTANCE' as const;
  componentProperties: Record<
    string,
    { type: string; value: string | boolean }
  >;
  constructor(public main: FakeComponent) {
    super();
    this.layoutMode = main.autoLayout ? 'HORIZONTAL' : 'NONE';
    this.horizontal = main.horizontal;
    this.vertical = main.vertical;
    this.componentProperties = structuredClone(main.properties);
    if (main.slotName) {
      const wrapper = new FakeNode();
      wrapper.name = 'Wrapper';
      wrapper.layoutMode = 'VERTICAL';
      wrapper.parent = this;
      this.children.push(wrapper);
      const slot = new FakeNode();
      slot.name = main.slotName;
      slot.type = main.slotType;
      slot.layoutMode = 'VERTICAL';
      slot.failAppend = main.failPlacement;
      slot.parent = wrapper;
      wrapper.children.push(slot);
    }
    for (const [key, value] of Object.entries(main.variantProperties))
      this.componentProperties[key] = { type: 'VARIANT', value };
  }
  detachInstance() {
    throw new Error('Exporter must never detach library instances');
  }
  setProperties(values: Record<string, string | boolean>) {
    for (const [key, value] of Object.entries(values)) {
      const prop = this.componentProperties[key];
      if (!prop) throw new Error(`Unknown property ${key}`);
      if (
        prop.type === 'TEXT' &&
        this.main.textFonts.some(
          (font) =>
            font !== mixedFont &&
            !this.main.loadedFonts.has(JSON.stringify(font)),
        )
      )
        throw new Error('Unloaded library font');
      if ((prop.type === 'BOOLEAN') !== (typeof value === 'boolean'))
        throw new Error(`Wrong property type ${key}`);
      if (prop.type === 'INSTANCE_SWAP' && !String(value).startsWith('id:'))
        throw new Error('Swap requires a node id');
    }
    const variant = {
      ...this.main.variantProperties,
      ...Object.fromEntries(
        Object.entries(values).filter(
          ([key]) => this.componentProperties[key]?.type === 'VARIANT',
        ),
      ),
    };
    if (this.main.variantSet) {
      const next = this.main.variantSet.children.find((c) =>
        Object.entries(variant).every(([k, v]) => c.variantProperties[k] === v),
      );
      if (!next) throw new Error('Invalid variant combination');
      this.main = next;
    }
    for (const [key, value] of Object.entries(values))
      this.componentProperties[key]!.value = value;
  }
}
class FakeComponent {
  type = 'COMPONENT' as const;
  id: string;
  parent?: FakeSet;
  variantSet?: FakeSet;
  horizontal = 'FIXED';
  vertical = 'FIXED';
  autoLayout = true;
  slotName: string | undefined;
  slotType: FakeNode['type'] = 'SLOT';
  failPlacement = false;
  textFonts: (FontName | typeof mixedFont)[] = [libraryFont];
  loadedFonts = new Set<string>();
  findAllWithCriteria() {
    return this.textFonts.map((fontName) => ({ fontName }));
  }
  constructor(
    public key: string,
    public variantProperties: Record<string, string>,
    public properties: Record<
      string,
      { type: string; value: string | boolean }
    >,
  ) {
    this.id = `id:${key}:${JSON.stringify(variantProperties)}`;
  }
  createInstance() {
    return new FakeInstance(this);
  }
}
class FakeSet {
  findAllWithCriteria() {
    return this.children.flatMap((c) => c.findAllWithCriteria());
  }
  type = 'COMPONENT_SET' as const;
  constructor(public children: FakeComponent[]) {
    children.forEach((c) => {
      c.parent = this;
      c.variantSet = this;
    });
  }
  defaultIndex = 0;
  get defaultVariant() {
    return this.children[this.defaultIndex]!;
  }
}
function library(source = bundle) {
  const target = fake();
  const entries = new Map<string, FakeComponent | FakeSet>();
  const all = (
    elements: (typeof source.ir.screens)[0]['elements'],
  ): typeof elements =>
    elements.flatMap((el) => [
      el,
      ...all(el.children),
      ...Object.values(el.props).flatMap((p) =>
        p.value.kind === 'component' ? all([p.value.element]) : [],
      ),
    ]);
  const elements = source.ir.screens.flatMap((s) => all(s.elements));
  for (const [name, mapping] of Object.entries(
    source.figmaMapping!.components,
  )) {
    const properties: FakeComponent['properties'] = {};
    const variants: Record<string, Set<string>> = {};
    const add = (key: string, value: string) =>
      (variants[key] ??= new Set()).add(value);
    for (const variant of Object.values(mapping.variants))
      for (const [key, value] of Object.entries(variant.properties))
        add(key, value);
    for (const [prop, m] of Object.entries(mapping.props)) {
      if (m.kind === 'variant') {
        for (const el of elements.filter((e) => e.type === name)) {
          const v = el.props[prop]?.value;
          if (v?.kind === 'enum' || v?.kind === 'string') add(m.name, v.value);
          else if (v?.kind === 'token') add(m.name, v.name);
        }
      } else
        properties[`${m.name.split('#')[0]}#live:123`] = {
          type: {
            text: 'TEXT',
            boolean: 'BOOLEAN',
            'instance swap': 'INSTANCE_SWAP',
          }[m.kind],
          value: m.kind === 'boolean' ? false : '',
        };
    }
    let combinations: Record<string, string>[] = [{}];
    for (const [key, values] of Object.entries(variants))
      combinations = combinations.flatMap((c) =>
        [...values].map((value) => ({ ...c, [key]: value })),
      );
    const components = combinations.map(
      (v) => new FakeComponent(mapping.key, v, properties),
    );
    components.forEach((c) => (c.slotName = mapping.slot));
    entries.set(
      mapping.key,
      Object.keys(variants).length ? new FakeSet(components) : components[0]!,
    );
  }
  const loadedFonts = new Set<string>();
  const loadFontAsync = vi.fn(async (font: FontName) => {
    loadedFonts.add(JSON.stringify(font));
  });
  const importComponentByKeyAsync = vi.fn(async (key: string) => {
    const entry = entries.get(key);
    if (!(entry instanceof FakeComponent))
      throw new Error('Unavailable component');
    entry.loadedFonts = loadedFonts;
    return entry;
  });
  const importComponentSetByKeyAsync = vi.fn(async (key: string) => {
    const entry = entries.get(key);
    if (!(entry instanceof FakeSet))
      throw new Error('Unavailable component set');
    entry.children.forEach((c) => (c.loadedFonts = loadedFonts));
    return entry;
  });
  return {
    ...target,
    entries,
    loadFontAsync,
    importComponentByKeyAsync,
    importComponentSetByKeyAsync,
    api: {
      ...target.api,
      mixed: mixedFont,
      loadFontAsync,
      importComponentByKeyAsync,
      importComponentSetByKeyAsync,
    } as unknown as FrameApi & LibraryApi,
  };
}
const exportLibrary = (
  target: ReturnType<typeof library>,
  source = bundle,
  screens = source.ir.screens.map((s) => s.name),
) =>
  buildLibraryFrames(
    target.api,
    target.page as unknown as PageNode,
    source,
    screens,
  );

test('listing flow uses at least 90% library instances and caches imports across screens/profiles', async () => {
  const target = library();
  const report = await exportLibrary(target);
  expect(
    report.instances / (report.instances + report.placeholders),
  ).toBeGreaterThanOrEqual(0.9);
  expect(report.instances).toBeGreaterThan(30);
  expect(report.fallbacks).toEqual([]);
  for (const name of ['Sheet', 'NavBar']) {
    const parents = flatten(target.page.children).filter(
      (n) => n.data.dacComponent === name,
    );
    expect(parents.length).toBeGreaterThan(0);
    expect(
      parents.some(
        (n) =>
          n.findOne((child) => child.name === 'Content')!.children.length > 0,
      ),
    ).toBe(true);
    expect(parents.every((n) => n.type === 'INSTANCE')).toBe(true);
  }
  for (const calls of [
    target.importComponentByKeyAsync.mock.calls,
    target.importComponentSetByKeyAsync.mock.calls,
  ])
    expect(new Set(calls.map(([key]) => key)).size).toBe(calls.length);
  const instances = flatten(target.page.children).filter(
    (n): n is FakeInstance => n instanceof FakeInstance,
  );
  expect(
    instances.some(
      (i) =>
        i.componentProperties['Text#live:123']?.value === '₹28,000 / month',
    ),
  ).toBe(true);
  expect(
    instances.some(
      (i) => i.componentProperties['Snap#live:123']?.value === true,
    ),
  ).toBe(true);
  expect(instances.every((i) => i.data.dacId && i.data.dacComponent)).toBe(
    true,
  );
  expect(instances.some((i) => i.horizontal === 'FILL')).toBe(true);
});
function single() {
  const source = structuredClone(bundle);
  const base = source.ir.screens
    .flatMap((s) => flattenElements(s.elements))
    .find((el) => el.type === 'Button')!;
  source.ir.screens = [
    { ...source.ir.screens[0]!, elements: [structuredClone(base)] },
  ];
  source.profiles = [source.profiles[0]!];
  return source;
}
function flattenElements(
  elements: (typeof bundle.ir.screens)[0]['elements'],
): typeof elements {
  return elements.flatMap((e) => [e, ...flattenElements(e.children)]);
}
test('re-export changes the selected library variant and resolves suffixed properties', async () => {
  const source = single();
  const el = source.ir.screens[0]!.elements[0]!;
  for (const tone of ['secondary', 'ghost']) {
    el.variant = tone;
    el.props.tone!.value = { kind: 'enum', type: 'Tone', value: tone };
    const target = library(source);
    const report = await exportLibrary(target, source);
    expect(report.instances).toBe(1);
    const instance = target.page.children[0]!.children[0] as FakeInstance;
    expect(instance.main.variantProperties.Tone).toBe(tone);
    expect(instance.componentProperties['Label#live:123']?.value).toBe(
      'Send message',
    );
    expect(instance.data.dacVariant).toBe(tone);
  }
});

test.each([
  'missing mapping',
  'failed import',
  'missing variant',
  'missing property',
  'wrong type',
  'ambiguous property',
  'invalid variant',
  'slot',
])(
  '%s falls back without aborting and records source and reason',
  async (scenario) => {
    const source = single();
    const el = source.ir.screens[0]!.elements[0]!;
    const mapping = source.figmaMapping!.components.Button!;
    const target = library(source);
    if (scenario === 'missing mapping') {
      delete source.figmaMapping!.components.Button;
      delete source.figmaKeys.Button;
    }
    if (scenario === 'failed import') target.entries.delete(mapping.key);
    if (scenario === 'missing variant') delete mapping.variants[el.variant!];
    if (scenario === 'missing property') mapping.props.label!.name = 'Missing';
    if (scenario === 'wrong type')
      el.props.label!.value = { kind: 'bool', value: true };
    if (scenario === 'invalid variant')
      el.props.tone!.value = { kind: 'enum', type: 'Tone', value: 'missing' };
    if (scenario === 'slot')
      el.children.push({ ...structuredClone(el), children: [] });
    if (scenario === 'ambiguous property') {
      mapping.props.label!.name = 'Label';
      const entry = target.entries.get(mapping.key) as FakeSet;
      entry.children.forEach(
        (c) => (c.properties['Label#other:0'] = { type: 'TEXT', value: '' }),
      );
    }
    const report = await exportLibrary(target, source);
    expect(report.placeholders).toBeGreaterThan(0);
    expect(report.fallbacks[0]).toMatchObject({
      id: el.id,
      file: el.span.file,
      line: el.span.start.line,
      reason: expect.any(String),
    });
    expect(target.page.children[0]!.children[0]!.data.dacStatus).toBe(
      'unmapped',
    );
    expect(
      flatten(target.page.children).filter((n) => n.type === 'INSTANCE'),
    ).toHaveLength(scenario === 'slot' ? 1 : 0);
  },
);

test('instance swap resolves a published key to a node id, with component-ref variants', async () => {
  for (const ref of [false, true]) {
    const source = single();
    const el = source.ir.screens[0]!.elements[0]!;
    source.figmaMapping!.components.Button!.props.icon = {
      name: 'Icon',
      kind: 'instance swap',
    };
    el.props.icon = {
      ...el.props.label!,
      value: ref
        ? {
            kind: 'component',
            component: 'IconButton',
            variant: null,
            element: {
              ...structuredClone(el),
              type: 'IconButton',
              variant: null,
              props: {},
              children: [],
            },
          }
        : { kind: 'string', value: 'published-icon' },
    };
    const target = library(source);
    target.entries.set(
      'published-icon',
      new FakeComponent('published-icon', {}, {}),
    );
    const report = await exportLibrary(target, source);
    expect(report.instances).toBe(1);
    const instance = target.page.children[0]!.children[0] as FakeInstance;
    expect(instance.componentProperties['Icon#live:123']?.value).toMatch(
      /^id:/,
    );
  }
});

test('non-auto-layout instances retain intrinsic sizing for hug and still support fill', async () => {
  const source = single();
  const target = library(source);
  const set = target.entries.get(source.figmaKeys.Button!) as FakeSet;
  set.children.forEach((c) => (c.autoLayout = false));
  const report = await exportLibrary(target, source);
  expect(report.instances).toBe(1);
  expect(target.page.children[0]!.children[0]).toMatchObject({
    horizontal: 'FILL',
    vertical: 'FIXED',
    layoutMode: 'NONE',
  });
});

test('fake library validates suffixes, types, swap ids and variant values', () => {
  const component = new FakeComponent(
    'test',
    { Tone: 'primary' },
    {
      'Label#1:1': { type: 'TEXT', value: '' },
      'Visible#1:2': { type: 'BOOLEAN', value: false },
      'Icon#1:3': { type: 'INSTANCE_SWAP', value: '' },
    },
  );
  new FakeSet([component]);
  const instance = component.createInstance();
  expect(() => instance.setProperties({ Label: 'text' })).toThrow(
    'Unknown property',
  );
  expect(() => instance.setProperties({ 'Visible#1:2': 'true' })).toThrow(
    'Wrong property type',
  );
  expect(() => instance.setProperties({ 'Icon#1:3': 'published-key' })).toThrow(
    'node id',
  );
  expect(() => instance.setProperties({ Tone: 'missing' })).toThrow(
    'Invalid variant',
  );
});

test('loads all imported text fonts once, skipping mixed, before setting text props', async () => {
  const source = single();
  const target = library(source);
  const set = target.entries.get(source.figmaKeys.Button!) as FakeSet;
  const second = { family: 'Library Serif', style: 'Bold' };
  set.children.forEach((c) => c.textFonts.push(second, mixedFont));
  const instance = set.defaultVariant.createInstance();
  expect(() =>
    instance.setProperties({ 'Label#live:123': 'Before loading' }),
  ).toThrow('Unloaded library font');
  const report = await exportLibrary(target, source);
  expect(report.instances).toBe(1);
  expect(target.loadFontAsync.mock.calls).toEqual([[libraryFont], [second]]);
});

test('font loading failure becomes a source-located fallback', async () => {
  const source = single();
  const target = library(source);
  target.loadFontAsync.mockRejectedValue(new Error('Font unavailable'));
  const report = await exportLibrary(target, source);
  expect(report.instances).toBe(0);
  expect(report.fallbacks[0]?.reason).toContain('Font unavailable');
});

test('partial variants preserve unspecified default properties regardless of set order', async () => {
  const source = single();
  const target = library(source);
  const set = target.entries.get(source.figmaKeys.Button!) as FakeSet;
  const original = set.defaultVariant;
  const tone = source.ir.screens[0]!.elements[0]!.props.tone!.value;
  if (tone.kind !== 'enum') throw new Error('Expected tone');
  const small = new FakeComponent(
    'small',
    { Tone: tone.value, Size: 'small' },
    original.properties,
  );
  const large = new FakeComponent(
    'large',
    { Tone: tone.value, Size: 'large' },
    original.properties,
  );
  const defaults = new FakeComponent(
    'default',
    { Tone: 'other', Size: 'large' },
    original.properties,
  );
  const replacement = new FakeSet([small, large, defaults]);
  replacement.defaultIndex = 2;
  target.entries.set(source.figmaKeys.Button!, replacement);
  expect((await exportLibrary(target, source)).instances).toBe(1);
  expect((target.page.children[0]!.children[0] as FakeInstance).main).toBe(
    large,
  );
  replacement.defaultIndex = 1;
  const again = library(source);
  again.entries.set(source.figmaKeys.Button!, replacement);
  expect((await exportLibrary(again, source)).instances).toBe(1);
  expect((again.page.children[0]!.children[0] as FakeInstance).main).toBe(
    large,
  );
});

test('remote component variants use setProperties without a parent set', async () => {
  const source = single();
  const el = source.ir.screens[0]!.elements[0]!;
  el.variant = 'secondary';
  el.props.tone!.value = { kind: 'enum', type: 'Tone', value: 'secondary' };
  const target = library(source);
  const set = target.entries.get(source.figmaKeys.Button!) as FakeSet;
  const imported = set.defaultVariant;
  delete imported.parent;
  target.entries.set(source.figmaKeys.Button!, imported);
  set.children.forEach((c) => (c.loadedFonts = imported.loadedFonts));
  expect((await exportLibrary(target, source)).instances).toBe(1);
  const instance = target.page.children[0]!.children[0] as FakeInstance;
  expect(instance.main.variantProperties.Tone).toBe('secondary');
});

test('IR sizing overrides only requested instance axes and keeps library defaults', async () => {
  for (const width of [undefined, 'fill', 'token']) {
    const source = single();
    const el = source.ir.screens[0]!.elements[0]!;
    delete el.props.width;
    if (width)
      el.props.width = {
        ...el.props.label!,
        value:
          width === 'fill'
            ? { kind: 'enum', type: 'Sizing', value: 'fill' }
            : { kind: 'token', category: 'size', name: 'card' },
      };
    source.ir.tokens ??= [];
    source.ir.tokens.push({
      path: 'size.card',
      type: 'number',
      values: { light: 240, dark: 240 },
    });
    const target = library(source);
    const set = target.entries.get(source.figmaKeys.Button!) as FakeSet;
    set.children.forEach((c) => {
      c.horizontal = 'FIXED';
      c.vertical = 'HUG';
    });
    expect((await exportLibrary(target, source)).instances).toBe(1);
    const instance = target.page.children[0]!.children[0] as FakeInstance;
    expect(instance.horizontal).toBe(width === 'fill' ? 'FILL' : 'FIXED');
    expect(instance.vertical).toBe('HUG');
    if (width === 'token') expect(instance.width).toBe(240);
  }
});

test('unmapped slot parents skip imports while their visible children still become instances', async () => {
  const source = single();
  const el = source.ir.screens[0]!.elements[0]!;
  source.ir.screens[0]!.elements = [
    {
      ...structuredClone(el),
      type: 'Sheet',
      variant: null,
      props: {},
      children: [el],
    },
  ];
  delete source.figmaMapping!.components.Sheet!.slot;
  const target = library(source);
  const report = await exportLibrary(target, source);
  expect(report).toMatchObject({ instances: 1, placeholders: 1 });
  expect(
    target.importComponentByKeyAsync.mock.calls.map(([key]) => key),
  ).not.toContain(source.figmaKeys.Sheet);
  expect(
    target.importComponentSetByKeyAsync.mock.calls.map(([key]) => key),
  ).not.toContain(source.figmaKeys.Sheet);
});

test.each(['SLOT', 'FRAME', 'missing', 'TEXT', 'failed'] as const)(
  'native children placement: %s',
  async (kind) => {
    const source = single();
    const child = source.ir.screens[0]!.elements[0]!;
    source.ir.screens[0]!.elements = [
      {
        ...structuredClone(child),
        type: 'Sheet',
        variant: null,
        props: {},
        children: [child],
      },
    ];
    const target = library(source);
    const main = target.entries.get(source.figmaKeys.Sheet!) as FakeComponent;
    main.slotType = kind === 'FRAME' || kind === 'TEXT' ? kind : 'SLOT';
    if (kind === 'missing') main.slotName = 'Absent';
    if (kind === 'failed') main.failPlacement = true;
    const report = await exportLibrary(target, source);
    if (kind === 'SLOT') {
      expect(report.placeholders).toBe(0);
      expect(report.instances).toBe(2);
      const sheet = flatten(target.page.children).find(
        (n) => n.data.dacComponent === 'Sheet',
      )!;
      expect(sheet.type).toBe('INSTANCE');
      const slot = sheet.findOne((n) => n.name === 'Content')!;
      expect(slot.layoutMode).toBe('VERTICAL');
      expect(slot.children).toHaveLength(1);
      expect(slot.children[0]!.data.dacComponent).toBe('Button');
      expect(report.warnings.some((w) => w.includes('detached'))).toBe(false);
    } else {
      expect(report).toMatchObject({ instances: 1, placeholders: 1 });
      expect(report.fallbacks[0]!.reason).toMatch(/slot|Slot/);
      if (kind === 'FRAME')
        expect(report.fallbacks[0]!.reason).toBe(
          'slot layer Content is a frame, not an editable slot; make it a Figma slot in the library',
        );
      expect(
        flatten(target.page.children).filter(
          (n) => n.data.dacComponent === 'Button',
        ),
      ).toHaveLength(1);
    }
  },
);

test('fake forbids append into ordinary instance sublayers', () => {
  const main = new FakeComponent('key', {}, {});
  main.slotName = 'Content';
  main.slotType = 'FRAME';
  const instance = main.createInstance();
  expect(() => instance.appendChild(new FakeNode())).toThrow('Cannot append');
  expect(() =>
    instance.findOne((n) => n.name === 'Content')!.appendChild(new FakeNode()),
  ).toThrow('Cannot append');
});

test.each(['duplicate', 'second-child failure'] as const)(
  'slot fallback handles %s without leaking child output',
  async (mode) => {
    const source = single();
    const child = source.ir.screens[0]!.elements[0]!;
    const second = { ...structuredClone(child), id: `${child.id}/Button[2]` };
    source.ir.screens[0]!.elements = [
      {
        ...structuredClone(child),
        id: `${child.id}/Sheet[1]`,
        type: 'Sheet',
        variant: null,
        props: {},
        children: [child, second],
      },
    ];
    const target = library(source);
    const main = target.entries.get(source.figmaKeys.Sheet!) as FakeComponent;
    const createInstance = main.createInstance.bind(main);
    let attempted: FakeInstance | undefined;
    let destination: FakeNode | undefined;
    const existing = new FakeNode();
    existing.name = 'Library default';
    let appends = 0;
    vi.spyOn(main, 'createInstance').mockImplementation(() => {
      const instance = createInstance();
      attempted = instance;
      const slot = instance.findOne((node) => node.name === 'Content')!;
      destination = slot;
      slot.appendChild(existing);
      if (mode === 'duplicate') {
        const duplicate = new FakeNode();
        duplicate.name = 'Content';
        duplicate.parent = slot.parent!;
        slot.parent!.children.push(duplicate);
      } else {
        const append = slot.appendChild.bind(slot);
        vi.spyOn(slot, 'appendChild').mockImplementation((node) => {
          if (++appends === 2) throw new Error('Second child rejected');
          append(node);
        });
      }
      return instance;
    });
    const report = await exportLibrary(target, source);
    expect(report).toMatchObject({ instances: 2, placeholders: 1 });
    expect(report.fallbacks).toHaveLength(1);
    expect(report.fallbacks[0]!.reason).toBe(
      mode === 'duplicate'
        ? 'Cannot resolve unique slot layer Content: found 2 matches'
        : 'Slot Content placement failed: Second child rejected',
    );
    expect(attempted!.removed).toBe(true);
    expect(destination!.children).toEqual([existing]);
    if (mode === 'second-child failure') expect(appends).toBe(2);
    const output = flatten(target.page.children);
    const placeholder = output.find(
      (node) => node.data.dacComponent === 'Sheet',
    )!;
    expect(placeholder.data.dacStatus).toBe('unmapped');
    expect(placeholder.type).toBe('FRAME');
    for (const id of [child.id, second.id])
      expect(output.filter((node) => node.data.dacId === id)).toHaveLength(1);
    expect(
      placeholder.children.filter((node) => node.type === 'INSTANCE'),
    ).toHaveLength(2);
  },
);
