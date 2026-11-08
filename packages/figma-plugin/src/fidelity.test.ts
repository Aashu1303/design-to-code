import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compile, type ir } from '@dac/compiler';
import { buildBundle } from './index.js';
import {
  exportTrees,
  fidelityReport,
  forecastFidelity,
  fidelityMarkdown,
  mappingGaps,
  groupFidelityEntries,
} from './fidelity.js';
import { buildFlow, type FlowPage } from './flow.js';
import { buildLibraryFrames } from './frames.js';
import { library } from './figma-fake.js';

const root = new URL('../../../fixtures/listing/', import.meta.url);
const files = ['ds', 'screens'].flatMap((dir) =>
  readdirSync(new URL(dir, root), { recursive: true })
    .filter(
      (n): n is string => typeof n === 'string' && /\.(dac|json)$/.test(n),
    )
    .map((name) => ({
      path: `${dir}/${name}`,
      source: readFileSync(new URL(`${dir}/${name}`, root), 'utf8'),
    })),
);
const compiled = compile(files);
const bundle = buildBundle(compiled.project!, compiled.figmaMapping!);

test('counts components separately from primitives, with exact threshold and no-component N/A', () => {
  const tree = exportTrees(bundle)[0]!;
  const native = structuredClone(tree.elements[0]!) as ir.Element;
  native.kind = 'native';
  native.children = [];
  const primitive = { ...native, kind: 'primitive' as const, type: 'Stack' };
  const composed = { ...native, kind: 'composed' as const };
  const trees = [
    {
      ...tree,
      elements: [
        ...Array.from({ length: 9 }, (_, i) => ({ ...native, id: String(i) })),
        composed,
        primitive,
      ],
    },
  ];
  const r = fidelityReport('actual', trees, (el) => ({
    instance: el !== composed,
    reasons:
      el === composed ? [{ kind: 'blocking', reason: 'Composed frame' }] : [],
  }));
  expect(r).toMatchObject({
    elements: 11,
    native: 9,
    composed: 1,
    primitives: 1,
    instances: 9,
    placeholders: 1,
    share: 0.9,
    passes: true,
  });
  expect(r.unmapped[0]).toMatchObject({
    component: composed.type,
    file: composed.span.file,
    line: composed.span.start.line,
    reason: 'Composed frame',
  });
  expect(
    fidelityReport('forecast', [{ ...tree, elements: [primitive] }], () => {
      throw new Error('primitive');
    }),
  ).toMatchObject({ share: null, passes: null });
});

test('forecast identifies missing keys, variants, props and slot placement without mutating input', () => {
  const b = structuredClone(bundle);
  delete b.figmaMapping!.components.Button;
  delete b.figmaKeys.Button;
  delete b.figmaMapping!.components.NavBar!.slot;
  delete b.figmaMapping!.components.Text!.variants.title;
  const original = JSON.stringify(b);
  const r = forecastFidelity(b);
  expect(r.mode).toBe('forecast');
  expect(
    r.unmapped.some(
      (u) => u.kind === 'blocking' && u.reason === 'No mapping for Button',
    ),
  ).toBe(true);
  expect(r.unmapped.some((u) => u.reason.includes('variant Text.title'))).toBe(
    true,
  );
  expect(r.unmapped.some((u) => u.reason.includes('slot children'))).toBe(true);
  expect(
    r.unmapped.some(
      (u) =>
        u.kind === 'property-gap' &&
        u.component === 'IconButton' &&
        u.reason.includes('icon'),
    ),
  ).toBe(true);
  expect(JSON.stringify(b)).toBe(original);
  expect(fidelityMarkdown(r)).toContain('Mapping-only forecast');
});

test('listing whole-flow counts match the manual inventory, including unchanged re-export', async () => {
  const r = forecastFidelity(bundle);
  const t = library(bundle);
  const actual = await buildFlow(t.api, t.page as unknown as FlowPage, bundle);
  const again = await buildFlow(t.api, t.page as unknown as FlowPage, bundle);
  expect(again.created).toHaveLength(0);
  expect(again.updated).toHaveLength(0);
  expect(again.fidelity).toEqual(actual.fidelity);
  expect(r).toMatchObject({
    elements: 180,
    native: 138,
    composed: 0,
    primitives: 42,
    instances: 138,
    placeholders: 0,
  });
  expect(actual.fidelity).toMatchObject({
    elements: 180,
    native: 138,
    composed: 0,
    primitives: 42,
    instances: 138,
    placeholders: 0,
  });
  expect(
    r.screens.map(
      ({ screen, native, primitives, instances, placeholders }) => ({
        screen,
        native,
        primitives,
        instances,
        placeholders,
      }),
    ),
  ).toEqual([
    {
      screen: 'ContactSheet',
      native: 12,
      primitives: 3,
      instances: 12,
      placeholders: 0,
    },
    {
      screen: 'ListingDetail',
      native: 54,
      primitives: 12,
      instances: 54,
      placeholders: 0,
    },
    {
      screen: 'ListingDetail.empty',
      native: 42,
      primitives: 12,
      instances: 42,
      placeholders: 0,
    },
    {
      screen: 'ListingList',
      native: 30,
      primitives: 15,
      instances: 30,
      placeholders: 0,
    },
  ]);
  expect(actual.fidelity.elements).toBe(r.elements);
  expect(actual.fidelity.native).toBe(r.native);
  expect(actual.fidelity.primitives).toBe(r.primitives);
  expect(actual.fidelity.instances).toBe(actual.fidelity.native);
  expect(r.share).toBe(actual.fidelity.share);
  expect(actual.fidelity.share).toBe(1);
  expect(r.unmapped).toHaveLength(42);
  expect(r.unmapped.every((u) => u.kind === 'property-gap')).toBe(true);
  const groups = groupFidelityEntries(r.unmapped);
  expect(groups).toHaveLength(7);
  expect(groups.every((g) => g.entries.length === 6)).toBe(true);
  const markdown = fidelityMarkdown(r);
  expect(markdown).toContain('## Property gaps');
  expect(markdown.match(/^- /gm)).toHaveLength(7);
  expect(markdown).toContain('6 occurrences');
  expect(actual.fidelity.unmapped.length).toBeGreaterThan(0);
});

test('actual export keeps runtime fallback reasons and source locations across re-export', async () => {
  const b = structuredClone(bundle);
  const t = library(b);
  t.api.importComponentByKeyAsync = async () => {
    throw new Error('offline');
  };
  t.api.importComponentSetByKeyAsync = async () => {
    throw new Error('offline');
  };
  const first = await buildFlow(t.api, t.page as unknown as FlowPage, b);
  expect(first.fidelity).toMatchObject({
    instances: 0,
    share: 0,
    passes: false,
  });
  expect(first.fidelity.placeholders).toBe(first.fidelity.native);
  expect(
    first.fidelity.unmapped.some(
      (u) => u.reason.includes('offline') && u.line > 0 && u.id && u.file,
    ),
  ).toBe(true);
  const second = await buildFlow(t.api, t.page as unknown as FlowPage, b);
  expect(second.fidelity).toEqual(first.fidelity);
  const selected = await buildLibraryFrames(
    t.api,
    t.page as unknown as PageNode,
    b,
    ['ListingDetail'],
  );
  expect(selected.fidelity.screens.map((s) => s.screen)).toEqual([
    'ListingDetail',
  ]);
  expect(selected.fidelity.native).toBe(27);
});

test('missing variant is blocking in both mapping forecast and actual export', async () => {
  const b = structuredClone(bundle);
  delete b.figmaMapping!.components.Text!.variants.title;
  const forecast = forecastFidelity(b);
  const t = library(bundle);
  const actual = await buildFlow(t.api, t.page as unknown as FlowPage, b);
  expect(forecast).toMatchObject({
    instances: 117,
    placeholders: 21,
    passes: false,
  });
  expect(forecast.share).toBe(actual.fidelity.share);
  expect(actual.fidelity.instances).toBe(forecast.instances);
  expect(actual.fidelity.placeholders).toBe(forecast.placeholders);
  expect(forecast.unmapped.filter((u) => u.kind === 'blocking')).toHaveLength(
    21,
  );
  expect(
    forecast.unmapped.filter((u) => u.kind === 'property-gap'),
  ).toHaveLength(42);
});

test('none-valued omitted props do not produce property gaps or exporter warnings', async () => {
  const b = structuredClone(bundle);
  const screen = b.ir.screens.find((s) => s.name === 'ContactSheet')!;
  const sheet = screen.elements[0]!;
  const prop = structuredClone(sheet.props.title!);
  prop.value = { kind: 'none' };
  sheet.props.unmapped = prop;
  expect(mappingGaps(b, sheet)).toEqual([]);
  const t = library(b);
  const actual = await buildLibraryFrames(
    t.api,
    t.page as unknown as PageNode,
    b,
    [screen.name],
  );
  expect(actual.instances).toBe(12);
  expect(
    actual.warnings.some((w) => w.includes('props without Figma mappings')),
  ).toBe(false);
  expect(actual.fidelity.unmapped).toEqual([]);
});

test('nested and value-mapped props are forecast covered; unresolved exposed instances are actual property gaps', async () => {
  const b = structuredClone(bundle);
  const mapping = b.figmaMapping!.components.Button!;
  mapping.props.label = { ...mapping.props.label!, path: 'Confirm button' };
  mapping.props.tone = {
    ...mapping.props.tone!,
    values: { useSoon: 'Use soon' },
  };
  b.ir.screens = b.ir.screens.filter((s) => s.name === 'ListingDetail');
  const t = library(b);
  const forecast = forecastFidelity(b);
  expect(
    forecast.unmapped.some(
      (u) => u.component === 'Button' && /label|tone/.test(u.reason),
    ),
  ).toBe(false);
  const actual = await buildLibraryFrames(
    t.api,
    t.page as unknown as PageNode,
    b,
    ['ListingDetail'],
  );
  const gaps = actual.fidelity.unmapped.filter((u) =>
    u.reason.startsWith('Exposed instance '),
  );
  expect(gaps).toHaveLength(3);
  expect(gaps).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        reason:
          'Exposed instance Confirm button: expected exactly one, found 0',
      }),
    ]),
  );
  expect(actual.fidelity.instances).toBe(27);
  expect(actual.fidelity.share).toBe(forecast.share);
  expect(actual.fidelity.placeholders).toBe(0);
  expect(gaps.every((u) => u.kind === 'property-gap')).toBe(true);
  expect(
    actual.fidelity.unmapped.some(
      (u) => u.kind === 'blocking' && u.reason.startsWith('Exposed instance '),
    ),
  ).toBe(false);
});
