/* eslint-disable @typescript-eslint/no-explicit-any -- loose fake Figma nodes */
import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compile, type ir } from '@dac/compiler';
import { buildBundle, type Bundle } from './index.js';
import { buildFlow, flowOrder, type FlowPage } from './flow.js';
import type { FrameApi } from './frames.js';
import type { LibraryApi } from './library.js';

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
const copy = () => structuredClone(bundle);

let nextId = 1;
const live = new Set<FakeNode>();
class FakeNode {
  id = `1:${nextId++}`;
  name = '';
  type = 'FRAME';
  children: FakeNode[] = [];
  parent?: FakeNode;
  x = 0;
  y = 0;
  width = 100;
  height = 100;
  layoutMode = 'NONE';
  data: Record<string, string> = {};
  reactions: unknown[] = [];
  overlayPositionType = 'CENTER';
  removed = false;
  constructor() {
    live.add(this);
  }
  findAll(predicate: (node: FakeNode) => boolean): FakeNode[] {
    return this.children.flatMap((node) => [
      ...(predicate(node) ? [node] : []),
      ...node.findAll(predicate),
    ]);
  }
  appendChild(child: FakeNode) {
    child.parent?.children.splice(child.parent.children.indexOf(child), 1);
    child.parent = this;
    this.children.push(child);
  }
  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
  remove() {
    this.removed = true;
    live.delete(this);
    this.parent?.children.splice(this.parent.children.indexOf(this), 1);
    delete this.parent;
  }
  setPluginData(key: string, value: string) {
    this.data[key] = value;
  }
  getPluginData(key: string) {
    return this.data[key] ?? '';
  }
  setBoundVariable() {}
  async setReactionsAsync(reactions: any[]) {
    setCalls++;
    for (const r of reactions) {
      if (!Array.isArray(r.actions) || !r.trigger?.type)
        throw new Error('Invalid reaction');
      for (const a of r.actions) {
        if (a.type === 'BACK') continue;
        if (a.type !== 'NODE') throw new Error(`Unsupported action ${a.type}`);
        const dest = [...live].find((n) => n.id === a.destinationId);
        if (!dest || dest.parent?.type !== 'PAGE')
          throw new Error('Destination must be a top-level frame');
        if (!['NAVIGATE', 'OVERLAY'].includes(a.navigation))
          throw new Error('Bad navigation');
      }
    }
    this.reactions = reactions;
  }
  set layoutSizingHorizontal(_: string) {}
  set layoutSizingVertical(_: string) {}
}
let setCalls = 0;
class FakePage extends FakeNode {
  override type = 'PAGE';
  startPoints: { nodeId: string; name: string }[] = [];
  get flowStartingPoints() {
    return this.startPoints;
  }
  set flowStartingPoints(points) {
    for (const p of points)
      if (!live.has([...live].find((n) => n.id === p.nodeId)!))
        throw new Error('Unknown starting point node');
    this.startPoints = points;
  }
}
function fake(lockOverlay = false) {
  const page = new FakePage();
  const frame = () => {
    const node = new FakeNode();
    if (lockOverlay)
      Object.defineProperty(node, 'overlayPositionType', {
        get: () => 'CENTER',
      });
    return node;
  };
  const api = {
    createFrame: frame,
    createText: () => Object.assign(new FakeNode(), { type: 'TEXT' }),
    variables: { setBoundVariableForPaint: (paint: unknown) => paint },
    importComponentByKeyAsync: async () => {
      throw new Error('offline');
    },
    importComponentSetByKeyAsync: async () => {
      throw new Error('offline');
    },
    loadFontAsync: async () => {},
    mixed: Symbol('mixed'),
  };
  return {
    page,
    api: api as unknown as FrameApi & LibraryApi,
    flow: (b: Bundle, options = {}) =>
      buildFlow(api as never, page as unknown as FlowPage, b, options),
  };
}
const top = (page: FakePage, name: string) =>
  page.children.find((n) => n.name === name)!;
const nodeById = (page: FakePage, id: string) =>
  page.findAll((n) => n.data.dacId === id)[0]!;
const reactionsOf = (page: FakePage) =>
  page
    .findAll((n) => n.reactions.length > 0)
    .flatMap((n) => n.reactions as any[]);
const profile0 = bundle.ir.profiles[0]!.name;
const findInteraction = (b: Bundle, kind: string) => {
  const found: { el: ir.Element; i: ir.Interaction }[] = [];
  const visit = (els: ir.Element[]) =>
    els.forEach((el) => {
      el.interactions.forEach(
        (i) => i.action.kind === kind && found.push({ el, i }),
      );
      visit(el.children);
    });
  b.ir.screens.forEach((s) => visit(s.elements));
  return found;
};

test('flow order: start screen first, then go targets breadth first, states after their screen', () => {
  expect(flowOrder(bundle).map((i) => `${i.screen.name}/${i.state}`)).toEqual([
    'ListingList/default',
    'ListingDetail/default',
    'ListingDetail/saved',
    'ListingDetail.empty/default',
    'ListingDetail.empty/saved',
    'ContactSheet/default',
  ]);
  expect(flowOrder(bundle, 'ContactSheet')[0]!.screen.name).toBe(
    'ContactSheet',
  );
});

test('frames sit left to right by flow order with one row per profile', async () => {
  const { flow, page } = fake();
  const report = await flow(bundle);
  expect(report.start).toBe('ListingList');
  const profiles = bundle.ir.profiles.map((p) => p.name);
  expect(page.children.map((n) => n.name)).toHaveLength(
    flowOrder(bundle).reduce(
      (n, i) => n + profiles.filter((p) => i.screen.targets.includes(p)).length,
      0,
    ),
  );
  const rows = profiles.map((p) =>
    page.children.filter((n) => n.data.dacProfile === p),
  );
  rows.forEach((row, index) => {
    expect(row.map((n) => n.name.split(' · ')[0])).toEqual([
      'ListingList',
      'ListingDetail',
      'ListingDetail / saved',
      'ListingDetail.empty',
      'ListingDetail.empty / saved',
      'ContactSheet',
    ]);
    expect(row.map((n) => n.x)).toEqual(
      [...row.map((n) => n.x)].sort((a, b) => a - b),
    );
    expect(new Set(row.map((n) => n.y)).size).toBe(1);
    if (index) expect(row[0]!.y).toBeGreaterThan(rows[index - 1]![0]!.y);
  });
});

test('go, sheet, back and state become Figma prototype reactions on the element node', async () => {
  const { flow, page } = fake();
  await flow(bundle);
  const target = (r: any) =>
    page.children.find((n) => n.id === r.actions[0].destinationId)!.name;
  const list = nodeById(page, 'ListingList:' + 'x');
  void list;
  const all = reactionsOf(page);
  const kinds = new Set(
    all.map(
      (r) =>
        `${r.trigger.type}:${r.actions[0].type}:${r.actions[0].navigation ?? ''}`,
    ),
  );
  expect(kinds).toEqual(
    new Set([
      'ON_CLICK:NODE:NAVIGATE',
      'ON_CLICK:NODE:OVERLAY',
      'ON_CLICK:BACK:',
    ]),
  );
  const named = (from: string) =>
    page
      .findAll((n) => n.reactions.length > 0)
      .filter((n) => n.name.startsWith(from) || true);
  void named;
  const push = findInteraction(bundle, 'go').filter(
    (x) => x.i.action.kind === 'go' && x.i.action.presentation === 'push',
  );
  expect(push.length).toBeGreaterThan(0);
  const first = push[0]!;
  const node = page.children
    .filter((f) => f.data.dacProfile === profile0)
    .flatMap((f) => f.findAll((n) => n.data.dacId === first.el.id))[0]!;
  expect(node.reactions).toEqual([
    {
      trigger: { type: 'ON_CLICK' },
      actions: [
        {
          type: 'NODE',
          destinationId: top(
            page,
            `${(first.i.action as any).screen} · ${profile0}`,
          ).id,
          navigation: 'NAVIGATE',
          transition: null,
        },
      ],
    },
  ]);
  const sheet = findInteraction(bundle, 'go').find(
    (x) => (x.i.action as any).presentation === 'sheet',
  )!;
  const sheetNode = page.children
    .filter((f) => f.data.dacProfile === profile0)
    .flatMap((f) => f.findAll((n) => n.data.dacId === sheet.el.id))[0]!;
  expect(target(sheetNode.reactions[0])).toBe(`ContactSheet · ${profile0}`);
  expect((sheetNode.reactions[0] as any).actions[0].navigation).toBe('OVERLAY');
  const state = findInteraction(bundle, 'state').find(
    (x) => (x.i.action as any).state === 'saved',
  )!;
  const stateNode = top(page, `ListingDetail · ${profile0}`).findAll(
    (n) => n.data.dacId === state.el.id,
  )[0]!;
  expect(target(stateNode.reactions[0])).toBe(
    `ListingDetail / saved · ${profile0}`,
  );
  const back = top(page, `ContactSheet · ${profile0}`).findAll(
    (n) => n.reactions.length > 0,
  )[0]!;
  expect(back.reactions[0]).toEqual({
    trigger: { type: 'ON_CLICK' },
    actions: [{ type: 'BACK' }],
  });
});

test('modal is an overlay on a centred frame, sheet bottom anchored, longpress is ON_PRESS', async () => {
  const sheetRun = fake();
  await sheetRun.flow(bundle);
  expect(
    top(sheetRun.page, `ContactSheet · ${profile0}`).overlayPositionType,
  ).toBe('BOTTOM_CENTER');
  expect(
    top(sheetRun.page, `ListingDetail · ${profile0}`).overlayPositionType,
  ).toBe('CENTER');

  const b = copy();
  const sheet = findInteraction(b, 'go').find(
    (x) => (x.i.action as any).presentation === 'sheet',
  )!;
  for (const x of findInteraction(b, 'go'))
    if ((x.i.action as any).presentation === 'sheet') {
      (x.i.action as any).presentation = 'modal';
      x.i.trigger = 'longpress';
    }
  const { flow, page } = fake();
  await flow(b);
  const node = page.children.flatMap((f) =>
    f.findAll((n) => n.data.dacId === sheet.el.id),
  )[0]!;
  expect(node.reactions[0]).toMatchObject({
    trigger: { type: 'ON_PRESS' },
    actions: [{ navigation: 'OVERLAY' }],
  });
  expect(top(page, `ContactSheet · ${profile0}`).overlayPositionType).toBe(
    'CENTER',
  );
});

test('read-only overlay position is reported once instead of failing', async () => {
  const { flow } = fake(true);
  const report = await flow(bundle);
  expect(
    report.warnings.filter((w) => w.includes('cannot set overlay position')),
  ).toHaveLength(1);
});

test('the start screen is the flow starting point of every profile', async () => {
  const { flow, page } = fake();
  await flow(bundle);
  expect(page.flowStartingPoints).toEqual(
    bundle.ir.profiles.map((p) => ({
      nodeId: top(page, `ListingList · ${p.name}`).id,
      name: `ListingList · ${p.name}`,
    })),
  );
  const other = fake();
  await other.flow(bundle, { start: 'ListingDetail' });
  expect(other.page.flowStartingPoints.map((p) => p.name)[0]).toBe(
    `ListingDetail · ${profile0}`,
  );
  await expect(other.flow(bundle, { start: 'Nope' })).rejects.toThrow(
    'Unknown start',
  );
});

const snap = (page: FakePage) =>
  JSON.stringify(page.children, (k, v) => (k === 'parent' ? undefined : v));

test('re-export changes nothing: same nodes, no writes, no duplicates', async () => {
  const { flow, page } = fake();
  const first = await flow(bundle);
  const nodes = [...page.children];
  const before = snap(page);
  setCalls = 0;
  const second = await flow(bundle);
  expect(page.children).toEqual(nodes);
  page.children.forEach((n, i) => expect(n).toBe(nodes[i]));
  expect(snap(page)).toBe(before);
  expect(setCalls).toBe(0);
  expect(second.created).toEqual([]);
  expect(second.updated).toEqual([]);
  expect(second.unchanged).toHaveLength(first.created.length);
  expect(second.removed).toEqual([]);
});

test('an edit rebuilds only the affected screen frames in place', async () => {
  const { flow, page } = fake();
  await flow(bundle);
  const nodes = new Map(page.children.map((n) => [n.name, n]));
  const positions = new Map(page.children.map((n) => [n.name, [n.x, n.y]]));
  const detailBefore = snap(page);
  const edited = copy();
  const list = edited.ir.screens.find((s) => s.name === 'ListingList')!;
  const strings: ir.Property[] = [];
  const visit = (els: ir.Element[]) =>
    els.forEach((el) => {
      Object.values(el.props).forEach(
        (p) => p.value.kind === 'string' && strings.push(p),
      );
      visit(el.children);
    });
  visit(list.elements);
  (strings[0]!.value as { value: string }).value = 'Edited title';
  const report = await flow(edited);
  expect(report.updated.sort()).toEqual(
    bundleProfileNames()
      .map((p) => `ListingList · ${p}`)
      .sort(),
  );
  expect(report.created).toEqual([]);
  expect(report.unchanged.length).toBe(page.children.length - 3);
  for (const n of page.children) {
    expect(n).toBe(nodes.get(n.name));
    expect([n.x, n.y]).toEqual(positions.get(n.name));
  }
  expect(snap(page)).not.toBe(detailBefore);
  // Links from the rebuilt screen still point at live frames.
  for (const r of reactionsOf(page))
    if (r.actions[0].destinationId)
      expect(
        live.has([...live].find((n) => n.id === r.actions[0].destinationId)!),
      ).toBe(true);
});
function bundleProfileNames() {
  return bundle.ir.profiles.map((p) => p.name);
}

test('removed screens and states are deleted and reported; unrelated frames stay', async () => {
  const { flow, page } = fake();
  await flow(bundle);
  const nodes = new Map(page.children.map((n) => [n.name, n]));
  const cut = copy();
  cut.ir.screens = cut.ir.screens.filter((s) => s.name !== 'ContactSheet');
  const report = await flow(cut);
  expect(report.removed.sort()).toEqual(
    bundleProfileNames()
      .map((p) => `ContactSheet · ${p}`)
      .sort(),
  );
  expect(page.children.some((n) => n.name.startsWith('ContactSheet'))).toBe(
    false,
  );
  expect(nodes.get(`ContactSheet · ${profile0}`)!.removed).toBe(true);
  expect(top(page, `ListingList · ${profile0}`)).toBe(
    nodes.get(`ListingList · ${profile0}`),
  );
  expect(report.warnings.some((w) => w.includes('no frame'))).toBe(true);
  // The dangling sheet link is cleared, not left pointing at a deleted frame.
  expect(
    reactionsOf(page).every(
      (r) =>
        r.actions[0].type === 'BACK' ||
        live.has([...live].find((n) => n.id === r.actions[0].destinationId)!),
    ),
  ).toBe(true);
  const names = page.children.map((n) => n.name);
  expect(new Set(names).size).toBe(names.length);
});

test('frames a designer added without plugin data are never touched', async () => {
  const { flow, page } = fake();
  const mine = new FakeNode();
  mine.name = 'Notes';
  page.appendChild(mine);
  await flow(bundle);
  const cut = copy();
  cut.ir.screens = cut.ir.screens.slice(0, 1);
  await flow(cut);
  expect(page.children).toContain(mine);
});

test('new screens append after existing frames without moving them', async () => {
  const { flow, page } = fake();
  const partial = copy();
  partial.ir.screens = partial.ir.screens.filter(
    (s) => s.name !== 'ContactSheet',
  );
  await flow(partial);
  const before = new Map(page.children.map((n) => [n.name, n.x]));
  const report = await flow(bundle);
  expect(report.created).toHaveLength(bundleProfileNames().length);
  for (const [name, x] of before) expect(top(page, name).x).toBe(x);
  const row = page.children.filter((n) => n.data.dacProfile === profile0);
  const sheet = top(page, `ContactSheet · ${profile0}`);
  expect(sheet.x).toBeGreaterThanOrEqual(
    Math.max(...row.filter((n) => n !== sheet).map((n) => n.x + n.width)),
  );
});
