import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compile } from '@dac/compiler';
import { buildBundle } from './index.js';
import { buildFrames, type FrameApi } from './frames.js';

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
  type: 'FRAME' | 'TEXT' = 'FRAME';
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
    child.parent = this;
    this.children.push(child);
  }
  resize(width: number, height: number) {
    if (width <= 0 || height <= 0) throw new Error('Invalid size');
    this.width = width;
    this.height = height;
  }
  setPluginData(key: string, value: string) {
    this.data[key] = value;
  }
  getPluginData(key: string) {
    return this.data[key] ?? '';
  }
  setBoundVariable(field: string, variable: Variable) {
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
function fake() {
  const page = new FakeNode();
  const api = {
    createFrame: () => new FakeNode(),
    createText: () => Object.assign(new FakeNode(), { type: 'TEXT' }),
    variables: {
      setBoundVariableForPaint: (
        paint: SolidPaint,
        field: string,
        variable: Variable,
      ) => ({ ...paint, boundVariables: { [field]: variable.name } }),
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
