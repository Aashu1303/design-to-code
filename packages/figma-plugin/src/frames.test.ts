import { readFileSync, readdirSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { compile } from '@dac/compiler';
import { buildBundle } from './index.js';
import { buildFrames, buildLibraryFrames } from './frames.js';
import {
  FakeNode,
  FakeComponent,
  fake,
  flatten,
  library as makeLibrary,
  FakeInstance,
  FakeSet,
  mixedFont,
  libraryFont,
} from './figma-fake.js';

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
const library = (source = bundle) => makeLibrary(source);
function snapshot(node: FakeNode): unknown {
  const { parent: _parent, children, data, bindings, ...props } = node;
  void _parent;
  delete (props as Partial<FakeNode>).componentPropertyReferences;
  delete (props as Partial<FakeNode>).failAppend;
  for (const key of ['id', 'reactions', 'setReactionsCalls', 'overlaySettings'])
    delete (props as Record<string, unknown>)[key];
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
test.each(['sheet', 'modal'] as const)(
  'single-screen %s export uses overlay sizing',
  (presentation) => {
    const source = structuredClone(bundle);
    const destination = source.ir.screens.find(
      (screen) => screen.name === 'ContactSheet',
    )!;
    const visit = (elements: import('@dac/compiler').ir.Element[]) => {
      for (const element of elements) {
        for (const interaction of element.interactions)
          if (
            interaction.action.kind === 'go' &&
            interaction.action.screen === destination.name
          )
            interaction.action.presentation = presentation;
        visit(element.children);
      }
    };
    for (const screen of source.ir.screens) {
      visit(screen.elements);
      for (const state of screen.states)
        visit(state.effects.map((effect) => effect.element));
    }
    const { page, api } = fake();
    buildFrames(api, page as unknown as PageNode, source, [destination.name]);
    expect(page.children[0]).toMatchObject({
      fills: [],
      paddingTop: 0,
      paddingRight: 0,
      paddingBottom: 0,
      paddingLeft: 0,
      layoutSizingVertical: 'HUG',
      layoutSizingHorizontal: presentation === 'modal' ? 'HUG' : 'FIXED',
    });
  },
);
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
    expect(instance.horizontal).toBe(width === 'token' ? 'FIXED' : 'FILL');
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

test.each(['string', 'asset', 'enum'] as const)(
  'value-mapped %s swaps import the mapped key',
  async (kind) => {
    const source = single();
    const el = source.ir.screens[0]!.elements[0]!;
    const iconKey = source.figmaMapping!.components.IconButton!.key;
    source.figmaMapping!.components.Button!.props.icon = {
      name: 'Icon',
      kind: 'instance swap',
      values: { add: iconKey },
    };
    el.props.icon = {
      ...el.props.label!,
      value:
        kind === 'asset'
          ? { kind, assetKind: 'icon', name: 'add' }
          : kind === 'enum'
            ? { kind, type: 'Icon', value: 'add' }
            : { kind, value: 'add' },
    };
    const target = library(source);
    const report = await exportLibrary(target, source);
    expect(report.instances).toBe(1);
    expect(target.importComponentByKeyAsync).toHaveBeenCalledWith(iconKey);
    const instance = target.page.children[0]!.children[0] as FakeInstance;
    expect(instance.componentProperties['Icon#live:123']?.value).toMatch(
      /^id:/,
    );
  },
);

test.each([true, false])(
  'boolean variant %s is stringified and optionally value-mapped',
  async (value) => {
    for (const mapped of [false, true]) {
      const source = single();
      const el = source.ir.screens[0]!.elements[0]!;
      const mapping = source.figmaMapping!.components.Button!;
      el.variant = null;
      mapping.props = {
        selected: {
          name: 'Selected',
          kind: 'variant',
          ...(mapped ? { values: { true: 'Yes', false: 'No' } } : {}),
        },
      };
      el.props = {
        selected: { ...el.props.label!, value: { kind: 'bool', value } },
      };
      const target = library(source);
      const expected = mapped ? (value ? 'Yes' : 'No') : String(value);
      target.entries.set(
        mapping.key,
        new FakeComponent(mapping.key, { Selected: expected }, {}),
      );
      expect((await exportLibrary(target, source)).instances).toBe(1);
      const instance = target.page.children[0]!.children[0] as FakeInstance;
      expect(instance.componentProperties.Selected?.value).toBe(expected);
    }
  },
);

test.each([0, 1, 2, 3])(
  'nested exposed properties require exactly one matching instance (%i)',
  async (count) => {
    const source = single();
    const el = source.ir.screens[0]!.elements[0]!;
    const mapping = source.figmaMapping!.components.Button!;
    el.variant = null;
    const template = el.props.label!;
    el.props = {
      mainLabel: { ...template, value: { kind: 'string', value: 'Main' } },
      label: { ...template, value: { kind: 'string', value: 'Confirm' } },
      enabled: { ...template, value: { kind: 'bool', value: true } },
      tone: {
        ...template,
        value: { kind: 'enum', type: 'Tone', value: 'useSoon' },
      },
      icon: {
        ...template,
        value: { kind: 'asset', assetKind: 'icon', name: 'add' },
      },
    };
    mapping.props = {
      mainLabel: { name: 'Main', kind: 'text' },
      label: { name: 'Label#10:0', kind: 'text', path: 'Confirm button' },
      enabled: { name: 'Enabled', kind: 'boolean', path: 'Confirm button' },
      tone: {
        name: 'Tone',
        kind: 'variant',
        path: 'Confirm button',
        values: { useSoon: 'Use soon' },
      },
      icon: {
        name: 'Icon',
        kind: 'instance swap',
        path: 'Confirm button',
        values: { add: source.figmaMapping!.components.IconButton!.key },
      },
    };
    const target = library(source);
    const nested: FakeInstance[] = [];
    const main = new FakeComponent(
      mapping.key,
      {},
      { Main: { type: 'TEXT', value: '' } },
    );
    main.createInstance = () => {
      const instance = new FakeInstance(main);
      for (let i = 0; i < (count === 3 ? 1 : count); i++) {
        const child = new FakeInstance(
          new FakeComponent(
            'nested',
            { Tone: 'Default' },
            {
              [count === 3 ? 'Renamed' : 'Label#10:0']: {
                type: 'TEXT',
                value: '',
              },
              Enabled: { type: 'BOOLEAN', value: false },
              Icon: { type: 'INSTANCE_SWAP', value: '' },
            },
          ),
        );
        child.main.textFonts = [];
        child.name = 'Confirm button';
        instance.exposedInstances.push(child);
        nested.push(child);
      }
      return instance;
    };
    target.entries.set(mapping.key, main);
    const report = await exportLibrary(target, source);
    expect(report.instances).toBe(1);
    expect(report.fallbacks).toEqual([]);
    const instance = target.page.children[0]!.children[0] as FakeInstance;
    expect(instance.componentProperties.Main?.value).toBe('Main');
    if (count === 1) {
      expect(nested[0]!.componentProperties).toMatchObject({
        'Label#10:0': { value: 'Confirm' },
        Enabled: { value: true },
        Tone: { value: 'Use soon' },
        Icon: { value: expect.stringMatching(/^id:/) },
      });
    } else {
      expect(JSON.parse(instance.getPluginData('dacGap'))).toEqual([
        count === 3
          ? 'Confirm button: Cannot resolve text property label → Label#10:0'
          : `Exposed instance Confirm button: expected exactly one, found ${count}`,
      ]);
      expect(report.fidelity.unmapped).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: 'property-gap' }),
        ]),
      );
    }
  },
);

test('main properties refresh exposed instances before two independent paths are applied', async () => {
  const source = single();
  const el = source.ir.screens[0]!.elements[0]!;
  const mapping = source.figmaMapping!.components.Button!;
  el.variant = null;
  const template = el.props.label!;
  el.props = Object.fromEntries(
    ['main', 'cancel', 'confirm'].map((name) => [
      name,
      { ...template, value: { kind: 'string', value: name } },
    ]),
  );
  mapping.props = {
    main: { name: 'Main', kind: 'text' },
    cancel: { name: 'Label', kind: 'text', path: 'Cancel' },
    confirm: { name: 'Label', kind: 'text', path: 'Confirm' },
  };
  const target = library(source);
  const main = new FakeComponent(
    mapping.key,
    {},
    { Main: { type: 'TEXT', value: '' } },
  );
  const children = ['Cancel', 'Confirm'].map((name) => {
    const child = new FakeInstance(
      new FakeComponent(name, {}, { Label: { type: 'TEXT', value: '' } }),
    );
    child.main.textFonts = [];
    child.name = name;
    return child;
  });
  main.createInstance = () => {
    const instance = new FakeInstance(main);
    const set = instance.setProperties.bind(instance);
    instance.setProperties = (values) => {
      set(values);
      instance.exposedInstances = children;
    };
    return instance;
  };
  target.entries.set(mapping.key, main);
  expect((await exportLibrary(target, source)).instances).toBe(1);
  expect(children.map((c) => c.componentProperties.Label?.value)).toEqual([
    'cancel',
    'confirm',
  ]);
});

test.each([true, false])(
  'main variant maps values and passes through misses (%s)',
  async (mapped) => {
    const source = single();
    const el = source.ir.screens[0]!.elements[0]!;
    el.variant = null;
    const mapping = source.figmaMapping!.components.Button!;
    mapping.props = {
      label: { name: 'Tone', kind: 'variant', values: { Confirm: 'Mapped' } },
    };
    el.props.label!.value = {
      kind: 'string',
      value: mapped ? 'Confirm' : 'Other',
    };
    const target = library(source);
    target.entries.set(
      mapping.key,
      new FakeComponent(mapping.key, { Tone: mapped ? 'Mapped' : 'Other' }, {}),
    );
    expect((await exportLibrary(target, source)).instances).toBe(1);
    const instance = target.page.children[0]!.children[0] as FakeInstance;
    expect(instance.componentProperties.Tone?.value).toBe(
      mapped ? 'Mapped' : 'Other',
    );
  },
);

test('swap component-set keys resolve to the default component id', async () => {
  const source = single();
  source.figmaMapping!.components.Button!.props.label = {
    name: 'Icon',
    kind: 'instance swap',
    values: { swap: 'swap-set' },
  };
  source.ir.screens[0]!.elements[0]!.props.label!.value = {
    kind: 'string',
    value: 'swap',
  };
  const target = library(source);
  const component = new FakeComponent('swap-default', {}, {});
  target.entries.set('swap-set', new FakeSet([component]));
  expect((await exportLibrary(target, source)).instances).toBe(1);
  const instance = target.page.children[0]!.children[0] as FakeInstance;
  expect(instance.componentProperties['Icon#live:123']?.value).toBe(
    component.id,
  );
});

test.each(['bool', 'token', 'asset'] as const)(
  'rejects invalid scalar %s for the mapping kind before importing',
  async (kind) => {
    const source = single();
    const el = source.ir.screens[0]!.elements[0]!;
    el.variant = null;
    const propKind = kind === 'asset' ? 'variant' : 'instance swap';
    source.figmaMapping!.components.Button!.props = {
      label: { name: 'Icon', kind: propKind },
    };
    el.props.label!.value =
      kind === 'bool'
        ? { kind, value: true }
        : kind === 'asset'
          ? { kind, name: 'add', assetKind: 'icon' }
          : ({
              kind,
              name: 'wrong',
              category: 'color',
            } as import('@dac/compiler').ir.Value);
    const target = library(source);
    const report = await exportLibrary(target, source);
    expect(report.instances).toBe(0);
    expect(report.fallbacks[0]?.reason).toBe(`Invalid ${propKind} prop label`);
    expect(target.importComponentByKeyAsync).not.toHaveBeenCalledWith(
      kind === 'bool' ? 'true' : 'wrong',
    );
  },
);

test.each(['VERTICAL', 'HORIZONTAL'])(
  'native slot child sizing follows %s slot',
  async (axis) => {
    const source = single();
    const child = source.ir.screens[0]!.elements[0]!;
    delete child.props.width;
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
    const create = main.createInstance.bind(main);
    main.createInstance = () => {
      const instance = create();
      const slot = instance.findOne((n) => n.type === 'SLOT')!;
      slot.layoutMode = axis;
      slot.appendChild(Object.assign(new FakeNode(), { name: 'Sample' }));
      return instance;
    };
    await exportLibrary(target, source);
    const slot = flatten(target.page.children).find((n) => n.type === 'SLOT')!;
    expect(slot.children).toHaveLength(1);
    expect(slot.children[0]!.horizontal).toBe(
      axis === 'VERTICAL' ? 'FILL' : 'FIXED',
    );
  },
);

test('single-screen export starts after unrelated page content', () => {
  const target = fake();
  const existing = new FakeNode();
  existing.x = 1000;
  existing.width = 500;
  target.page.appendChild(existing);
  buildFrames(target.api, target.page as unknown as PageNode, bundle, [
    'ListingDetail',
  ]);
  expect(target.page.children[1]!.x).toBe(1580);
  expect(existing.x).toBe(1000);
});

test('native slot without DAC children preserves library defaults', async () => {
  const source = single();
  const el = source.ir.screens[0]!.elements[0]!;
  el.type = 'Sheet';
  el.variant = null;
  el.props = {};
  el.children = [];
  const target = library(source);
  const main = target.entries.get(source.figmaKeys.Sheet!) as FakeComponent;
  const create = main.createInstance.bind(main);
  const sample = new FakeNode();
  main.createInstance = () => {
    const instance = create();
    instance.findOne((n) => n.type === 'SLOT')!.appendChild(sample);
    return instance;
  };
  await exportLibrary(target, source);
  const slot = flatten(target.page.children).find((n) => n.type === 'SLOT')!;
  expect(slot.children).toEqual([sample]);
  expect(sample.removed).toBe(false);
});
