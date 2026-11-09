import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compile } from './index.js';

describe('compile', () => {
  it.each([
    [
      'duplicate prop',
      'use ds@1.0\ncomponent Card\n  props\n    title: Text\n    title: Text\n  Stack\n',
      'DAC038',
    ],
    [
      'duplicate trigger',
      'use ds@1.0\nscreen Home\n  targets: [ios/p]\n  Stack\n    on tap: go Home\n    on tap: go Home\n',
      'DAC048',
    ],
    [
      'missing profile fields',
      'use ds@1.0\nprofile ios/missing\n  platform: ios\n',
      'DAC049',
    ],
    [
      'empty targets',
      'use ds@1.0\nscreen Home\n  targets: []\n  Stack\n',
      'DAC050',
    ],
    [
      'component state action',
      'use ds@1.0\ncomponent Card\n  Stack\n    on tap: state missing\n',
      'DAC041',
    ],
  ])('keeps %s out of the fallback diagnostic', (_label, source, code) => {
    const result = compile([{ path: 'case.dac', source }]);
    expect(result.diagnostics.map(({ code }) => code)).toContain(code);
    expect(result.diagnostics.map(({ code }) => code)).not.toContain('DAC047');
    expect(result.diagnostics.every(({ range }) => range.start.line > 0)).toBe(
      true,
    );
  });

  it.each(
    readdirSync(resolve(import.meta.dirname, '../../../../fixtures/errors'))
      .filter((file) => file.endsWith('-lower.dac'))
      .map((file) =>
        resolve(import.meta.dirname, '../../../../fixtures/errors', file),
      ),
  )('matches lowerer error fixture %s', (file) => {
    const expected = JSON.parse(
      readFileSync(file.replace('.dac', '.expected.json'), 'utf8'),
    ) as string[];
    const result = compile([
      {
        path: 'profile.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
      { path: file.split('/').at(-1)!, source: readFileSync(file, 'utf8') },
      {
        path: 'tokens/spacing.json',
        source:
          '{"spacing":{"$type":"dimension","md":{"$value":{"value":16,"unit":"px"}},"sm":{"$value":{"value":8,"unit":"px"}}}}',
      },
    ]);
    expect(result.project).toBeUndefined();
    expect(result.diagnostics.map(({ code }) => code)).toEqual(expected);
  });

  it('lowers a project and records declarations and references', () => {
    const result = compile([
      {
        path: 'profile.dac',
        source:
          'profile ios/phone\n  platform: ios\n  viewport: 320x640\n  density: 2\n',
      },
      {
        path: 'home.dac',
        source:
          'use acme-ds@3.2\nscreen Home\n  targets: [ios/phone]\n  Stack\n',
      },
    ]);
    expect(result.diagnostics).toEqual([]);
    expect(result.project?.screens[0]?.elements[0]?.id).toBe('Home:Stack[1]');
    expect(
      result.symbols.map(({ kind, name, declaration }) => [
        kind,
        name,
        declaration,
      ]),
    ).toEqual([
      ['screen', 'Home', true],
      ['profile', 'ios/phone', false],
      ['profile', 'ios/phone', true],
    ]);
  });

  it('includes parser diagnostics and never throws', () => {
    const result = compile([
      { path: 'bad.dac', source: 'screen Home\n  targets: [\n' },
    ]);
    expect(result.project).toBeUndefined();
    expect(result.diagnostics.length).toBeGreaterThan(0);
  });

  it.each([
    ['self-recursive component', 'use ds@1.0\ncomponent Card\n  Card\n'],
    [
      'mutually recursive unused components',
      'use ds@1.0\ncomponent A\n  Stack\n    B\ncomponent B\n  Stack\n    A\n',
    ],
  ])('rejects %s without throwing', (_label, source) => {
    const result = compile([{ path: 'components.dac', source }]);
    expect(result.project).toBeUndefined();
    expect(result.diagnostics.map(({ code }) => code)).toContain('DAC045');
  });

  it.each([
    [
      'missing component root',
      'component Empty\n  props\n    title: Text\n',
      'DAC021',
    ],
    [
      'children under a component without a slot',
      'component Text native\n  props\n    text: Text\ncomponent Card\n  Stack\nscreen Home\n  targets: [ios/p]\n  Card\n    Text\n      text: "child"\n',
      'DAC022',
    ],
    [
      'typed slot receiving the wrong component',
      'component Button native\n  props\n    label: Text\ncomponent Text native\n  props\n    text: Text\ncomponent Bar native\n  props\n    children: Slot<Button>\nscreen Home\n  targets: [ios/p]\n  Bar\n    Text\n      text: "child"\n',
      'DAC023',
    ],
    [
      'children under Space',
      'component Text native\n  props\n    text: Text\nscreen Home\n  targets: [ios/p]\n  Space\n    Text\n      text: "child"\n',
      'DAC042',
    ],
  ])('reports %s in nested declarations', (_label, source, code) => {
    const result = compile([
      {
        path: 'p.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
      { path: 'x.dac', source: `use ds@1.0\n${source}` },
    ]);
    expect(result.project).toBeUndefined();
    expect(result.diagnostics.map(({ code: actual }) => actual)).toContain(
      code,
    );
  });

  it('accepts default and rejects states declared only on another screen', () => {
    const valid = compile([
      {
        path: 'x.dac',
        source:
          'use ds@1.0\nscreen Home\n  targets: [ios/p]\n  Stack\n    on tap: state default\n',
      },
      {
        path: 'p.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
    ]);
    expect(valid.diagnostics).toEqual([]);
    const invalid = compile([
      {
        path: 'x.dac',
        source:
          'use ds@1.0\nscreen Home\n  targets: [ios/p]\n  Stack\n    on tap: state saved\nscreen Other\n  targets: [ios/p]\n  state saved\n    missing\n      gap: md\n',
      },
      {
        path: 'p.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
    ]);
    expect(invalid.diagnostics.map(({ code }) => code)).toContain('DAC041');
  });

  it('resolves component, screen and profile names across files', () => {
    const result = compile([
      {
        path: 'screen.dac',
        source:
          'use ds@1.0\nscreen Home\n  targets: [ios/missing]\n  Missing\n    on tap: go Checkout\n',
      },
    ]);
    expect(result.project).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toEqual([
      'DAC014',
      'DAC004',
      'DAC010',
    ]);
  });

  it('diagnoses component inheritance depth across files', () => {
    const result = compile([
      {
        path: 'a/components.dac',
        source:
          'use ds@1.0\ncomponent Base\n  Stack\ncomponent Middle extends Base\n  props\n    title: Text\n',
      },
      {
        path: 'b/components.dac',
        source:
          'use ds@1.0\ncomponent Leaf extends Middle\n  props\n    badge: Text\n',
      },
    ]);
    expect(result.diagnostics.map(({ code }) => code)).toContain('DAC013');
  });

  it('reports a missing design-system selection with DAC039', () => {
    const result = compile([
      { path: 'missing-use.dac', source: 'screen Home\n  targets: [ios/p]\n' },
      {
        path: 'profile.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
    ]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual(['DAC039']);
  });

  it('resolves component variants and dotted screen navigation', () => {
    const valid = compile([
      {
        path: 'p.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
      {
        path: 'c.dac',
        source:
          'use ds@1.0\ncomponent Button native\n  props\n    tone: Tone = primary\n  variant primary\n    tone: primary\n',
      },
      {
        path: 's.dac',
        source:
          'use ds@1.0\nscreen Home\n  targets: [ios/p]\n  Button.primary\n    on tap: go Detail.empty\nscreen Detail\n  targets: [ios/p]\nscreen Detail.empty extends Detail\n  Stack\n',
      },
    ]);
    expect(valid.diagnostics.map((d) => d.code)).not.toContain('DAC010');
    const invalid = compile([
      {
        path: 'x.dac',
        source:
          'use ds@1.0\nscreen Home\n  Stack\n    on tap: go Detail.empty\n',
      },
    ]);
    expect(invalid.diagnostics.map((d) => d.code)).toContain('DAC010');
  });

  it('expands composed roots and projects children with caller ids', () => {
    const result = compile([
      {
        path: 'components.dac',
        source:
          'use ds@1.0\ncomponent Text native\n  props\n    text: Text\ncomponent IconButton native\n  props\n    icon: Icon = heart\ncomponent Box\n  props\n    title: Text\n    children: Slot<IconButton>\n  Stack\n    Text\n      text: title\n    children\n',
      },
      {
        path: 'screen.dac',
        source:
          'use ds@1.0\nscreen Home\n  targets: [ios/p]\n  Box\n    title: "Header"\n    IconButton\n',
      },
      {
        path: 'profile.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
    ]);
    expect(result.diagnostics).toEqual([]);
    const box = result.project!.screens[0]!.elements[0]!;
    expect(box.children[0]?.type).toBe('Stack');
    expect(box.children[0]?.children[1]?.id).toBe(
      'Home:Box[1]/children/IconButton[1]',
    );
    expect(box.children[0]?.children[0]?.props.text?.value).toEqual({
      kind: 'string',
      value: 'Header',
    });
    expect(box.props.title?.from).toBe('instance');
    expect(box.props.children?.value).toEqual({ kind: 'none' });
  });

  it('lets pins on composed and native slot children restart the screen path', () => {
    const result = compile([
      {
        path: 'components.dac',
        source:
          'use ds@1.0\ncomponent Button native\n  props\n    label: Text\ncomponent Box\n  props\n    children: Slot<Button>\n  Stack\n    children\ncomponent Bar native\n  props\n    children: Slot<Button>\n',
      },
      {
        path: 'screen.dac',
        source:
          'use ds@1.0\nscreen Home\n  targets: [ios/p]\n  Box\n    id: box\n    Button\n      id: projected\n      label: "Save"\n  Bar\n    Button\n      id: second\n      label: "Native"\n  state saved\n    projected\n      label: "Saved"\n',
      },
      {
        path: 'profile.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
    ]);
    expect(result.diagnostics).toEqual([]);
    const screen = result.project!.screens[0]!;
    expect(screen.elements[0]?.children[0]?.children[0]?.id).toBe(
      'Home:projected',
    );
    expect(screen.elements[1]?.children[0]?.id).toBe('Home:second');
    expect(screen.states[0]?.overrides[0]?.target).toBe('Home:projected');
  });

  it('inherits component props and expands the inherited root', () => {
    const result = compile([
      {
        path: 'components.dac',
        source:
          'use ds@1.0\ncomponent Text native\n  props\n    text: Text\ncomponent Base\n  props\n    title: Text = "Base title"\n  Stack\n    Text\n      text: title\ncomponent Derived extends Base\n  props\n    subtitle: Text = "Sub"\n',
      },
      {
        path: 'screen.dac',
        source: 'use ds@1.0\nscreen Home\n  targets: [ios/p]\n  Derived\n',
      },
      {
        path: 'profile.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
    ]);
    expect(result.diagnostics).toEqual([]);
    const derived = result.project!.components.find(
      (c) => c.name === 'Derived',
    )!;
    expect(derived.props.map((p) => [p.name, p.inheritedFrom])).toEqual([
      ['title', 'Base'],
      ['subtitle', null],
    ]);
    const instance = result.project!.screens[0]!.elements[0]!;
    expect(instance.children[0]?.children[0]?.props.text?.value).toEqual({
      kind: 'string',
      value: 'Base title',
    });
    expect(instance.props.title?.from).toBe('default');
  });

  it('assigns stable per-type paths and lets explicit ids ignore sibling insertion', () => {
    const compileScreen = (elements: string) =>
      compile([
        {
          path: 'p.dac',
          source:
            'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
        },
        {
          path: 's.dac',
          source: `use ds@1.0\ncomponent Text native\n  props\n    text: Text\nscreen Home\n  targets: [ios/p]\n${elements}`,
        },
      ]).project!.screens[0]!.elements;
    const before = compileScreen('  Stack\n  Text\n    id: pinned\n');
    const after = compileScreen('  Row\n  Stack\n  Text\n    id: pinned\n');
    expect(before[0]?.id).toBe('Home:Stack[1]');
    expect(after[1]?.id).toBe('Home:Stack[1]');
    expect(before[1]?.id).toBe('Home:pinned');
    expect(after[2]?.id).toBe('Home:pinned');
  });

  it('reports duplicate explicit ids with DAC012', () => {
    const result = compile([
      {
        path: 'p.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
      {
        path: 's.dac',
        source:
          'use ds@1.0\nscreen Home\n  targets: [ios/p]\n  Stack\n    id: same\n  Row\n    id: same\n',
      },
    ]);
    expect(result.diagnostics.map((d) => d.code)).toContain('DAC012');
    expect(result.diagnostics.find((d) => d.code === 'DAC012')).toMatchObject({
      line: 7,
      column: 9,
    });
  });

  it('lowers state overrides and inherits states onto screen variants', () => {
    const result = compile([
      {
        path: 'components.dac',
        source:
          'use ds@1.0\ncomponent Button native\n  props\n    label: Text\n',
      },
      {
        path: 'screen.dac',
        source:
          'use ds@1.0\nscreen Home\n  targets: [ios/p]\n  Button\n    id: save\n    label: "Save"\n  state saved\n    save\n      label: "Saved"\n      on tap: state default\nscreen Home.empty extends Home\n  save\n    label: "Empty"\n',
      },
      {
        path: 'profile.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
    ]);
    expect(result.diagnostics).toEqual([]);
    const base = result.project!.screens.find((s) => s.name === 'Home')!;
    const variant = result.project!.screens.find(
      (s) => s.name === 'Home.empty',
    )!;
    expect(base.states[0]?.overrides[0]?.target).toBe('Home:save');
    expect(base.states[0]?.effects[0]?.element.props.label?.value).toEqual({
      kind: 'string',
      value: 'Saved',
    });
    expect(variant.elements[0]?.props.label?.value).toEqual({
      kind: 'string',
      value: 'Empty',
    });
    expect(variant.states[0]?.inheritedFrom).toBe('Home');
  });

  it('re-materializes composed targets for state and screen variant overrides', () => {
    const result = compile([
      {
        path: 'components.dac',
        source:
          'use ds@1.0\ncomponent Text native\n  props\n    text: Text\ncomponent Card\n  props\n    title: Text\n  Stack\n    Text\n      text: title\n',
      },
      {
        path: 'screens.dac',
        source:
          'use ds@1.0\nscreen Home\n  targets: [ios/p]\n  Card\n    id: card\n    title: "a"\n  state saved\n    card\n      title: "b"\nscreen Home.v extends Home\n  card\n    title: "v"\n',
      },
      {
        path: 'profile.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
    ]);
    expect(result.diagnostics).toEqual([]);
    const home = result.project!.screens.find(
      (screen) => screen.name === 'Home',
    )!;
    const variant = result.project!.screens.find(
      (screen) => screen.name === 'Home.v',
    )!;
    const textValue = (element: (typeof home.elements)[number]) =>
      element.children[0]?.children[0]?.props.text?.value;
    expect(textValue(home.elements[0]!)).toMatchObject({
      kind: 'string',
      value: 'a',
    });
    expect(textValue(home.states[0]!.effects[0]!.element)).toMatchObject({
      kind: 'string',
      value: 'b',
    });
    expect(textValue(variant.elements[0]!)).toMatchObject({
      kind: 'string',
      value: 'v',
    });
  });

  it('reports an inherited state pin missing from a replacement screen', () => {
    const result = compile([
      {
        path: 'screen.dac',
        source:
          'use ds@1.0\nscreen Home\n  targets: [ios/p]\n  Stack\n    id: content\n  state saved\n    content\n      gap: sm\nscreen Home.empty extends Home\n  Row\n',
      },
      {
        path: 'profile.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
    ]);
    expect(result.diagnostics.map((d) => d.code)).toContain('DAC031');
  });

  it('expands component references with owner property ids', () => {
    const result = compile([
      {
        path: 'components.dac',
        source:
          'use ds@1.0\ncomponent EmptyState native\n  props\n    title: Text = "Empty"\n  variant noItems\n    title: "No items"\n',
      },
      {
        path: 'screen.dac',
        source:
          'use ds@1.0\nscreen Home\n  targets: [ios/p]\n  List\n    empty: [EmptyState.noItems, EmptyState.noItems]\n',
      },
      {
        path: 'profile.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
    ]);
    expect(result.diagnostics).toEqual([]);
    const empty = result.project!.screens[0]!.elements[0]!.props.empty!.value;
    expect(empty.kind).toBe('list');
    if (empty.kind === 'list') {
      expect(
        empty.items.map((item) =>
          item.kind === 'component' ? item.element.id : '',
        ),
      ).toEqual(['Home:List[1]#empty[1]', 'Home:List[1]#empty[2]']);
      const first = empty.items[0]!;
      if (first.kind === 'component') {
        expect(first.element.props.title?.value).toEqual({
          kind: 'string',
          value: 'No items',
        });
        expect(first.element.props.title?.from).toBe('variant');
      }
    }
  });

  it('indexes declarations and each named use at exact source ranges', () => {
    const source =
      'use ds@1.0\ncomponent Button native\n  props\n    label: Text\n  variant primary\n    label: "Save"\nscreen Home\n  targets: [ios/p]\n  Button.primary\n    id: save\n    label: "Save"\n    on tap: go Detail.empty\n  Stack\n    gap: md\n  state saved\n    save\n      label: "Saved"\n      on tap: state saved\nscreen Detail\n  targets: [ios/p]\nscreen Detail.empty extends Detail\n  Stack\n';
    const result = compile([
      { path: 'all.dac', source },
      {
        path: 'profile.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
      {
        path: 'ds/tokens/spacing.json',
        source:
          '{\n  "spacing": {\n    "$type": "dimension",\n    "md": {\n      "$value": { "value": 16, "unit": "px" }\n    }\n  }\n}',
      },
    ]);
    expect(result.symbols.length).toBeGreaterThan(15);
    const sources = new Map([
      ['all.dac', source],
      [
        'profile.dac',
        'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      ],
      [
        'ds/tokens/spacing.json',
        '{\n  "spacing": {\n    "$type": "dimension",\n    "md": {\n      "$value": { "value": 16, "unit": "px" }\n    }\n  }\n}',
      ],
    ]);
    for (const symbol of result.symbols) {
      expect(
        sources
          .get(symbol.file)
          ?.slice(symbol.range.start.offset, symbol.range.end.offset),
      ).toBe(
        symbol.kind === 'token' ? symbol.name.split('.').at(-1) : symbol.name,
      );
    }
    expect(result.symbols).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'component',
          name: 'Button',
          declaration: true,
        }),
        expect.objectContaining({
          kind: 'component',
          name: 'Button',
          declaration: false,
        }),
        expect.objectContaining({
          kind: 'variant',
          name: 'primary',
          declaration: false,
        }),
        expect.objectContaining({
          kind: 'profile',
          name: 'ios/p',
          declaration: false,
        }),
        expect.objectContaining({
          kind: 'screen',
          name: 'Detail',
          declaration: false,
        }),
        expect.objectContaining({
          kind: 'variant',
          name: 'empty',
          declaration: false,
        }),
        expect.objectContaining({
          kind: 'state',
          name: 'saved',
          declaration: false,
        }),
        expect.objectContaining({
          kind: 'id',
          name: 'save',
          declaration: true,
        }),
        expect.objectContaining({
          kind: 'id',
          name: 'save',
          declaration: false,
        }),
        expect.objectContaining({
          kind: 'token',
          name: 'spacing.md',
          declaration: false,
        }),
        expect.objectContaining({
          kind: 'token',
          name: 'spacing.md',
          declaration: true,
        }),
      ]),
    );
  });

  it('compiles the listing project', () => {
    const root = resolve(import.meta.dirname, '../../../../fixtures/listing');
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory()
          ? files(resolve(dir, entry.name))
          : entry.name.endsWith('.dac') || entry.name.endsWith('.json')
            ? [resolve(dir, entry.name)]
            : [],
      );
    const paths = files(root).sort();
    const input = (selected: string[]) =>
      selected.map((path) => ({
        path: path.slice(root.length + 1),
        source: readFileSync(path, 'utf8'),
      }));
    const result = compile(input(paths));
    expect(result.diagnostics).toEqual([]);
    expect(result.project).toBeDefined();
    expect(result.project).toMatchSnapshot();
    const handPaths = paths
      .filter(
        (path) =>
          !path.endsWith('ListingDetail.empty.dac') &&
          !path.endsWith('ListingList.dac'),
      )
      .sort();
    const handProject = compile(input(handPaths));
    expect(handProject.diagnostics).toEqual([]);
    const expected = JSON.parse(
      readFileSync(resolve(root, 'ir/ListingDetail.ir.json'), 'utf8'),
    ) as unknown;
    expect(handProject.project).toEqual(expected);
    const reversed = compile(input([...handPaths].reverse()));
    expect(reversed.project).toEqual(handProject.project);
    expect(reversed.symbols).toEqual(handProject.symbols);
  });

  it('lowers a large generated screen without quadratic sibling counting', () => {
    const count = 10_000;
    const source = `use ds@1.0\nscreen Large\n  targets: [ios/p]\n${'  Space\n'.repeat(count)}`;
    const result = compile([
      {
        path: 'p.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
      { path: 'large.dac', source },
    ]);
    expect(result.diagnostics).toEqual([]);
    expect(result.project?.screens[0]?.elements).toHaveLength(count);
    expect(result.project?.screens[0]?.elements.at(-1)?.id).toBe(
      `Large:Space[${count}]`,
    );
  });

  it('bounds diamond component DAG cycle checks and expansion', () => {
    const depth = 22;
    const layers = Array.from({ length: depth }, (_, i) =>
      i === depth - 1
        ? `component C${i}\n  Space\n`
        : `component C${i}\n  Stack\n    C${i + 1}\n    C${i + 1}\n`,
    ).join('');
    const result = compile([
      {
        path: 'p.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
      {
        path: 'diamond.dac',
        source: `use ds@1.0\n${layers}screen Bomb\n  targets: [ios/p]\n  C0\n`,
      },
    ]);
    expect(result.project).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toContain('DAC047');
  });
});
