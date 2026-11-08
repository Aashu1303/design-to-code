/* eslint-disable @typescript-eslint/no-explicit-any -- loose fake Figma nodes */
import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compile, ir } from '@dac/compiler';
import { buildBundle, type Bundle } from './index.js';
import { buildFlow, flowOrder, overlayTodo, type FlowPage } from './flow.js';
import type { FrameApi } from './frames.js';
import type { LibraryApi } from './library.js';
import {
  FakeNode,
  attached,
  fake as sharedFake,
  flatten,
  library,
  nodeWithId,
  type FakePage,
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
const copy = (): Bundle => structuredClone(bundle);
const profileNames = bundle.ir.profiles.map((p) => p.name);
const profile0 = profileNames[0]!;

// Offline library: every import fails, so native elements become marked placeholder frames.
function placeholders() {
  const base = sharedFake();
  const api = {
    ...base.api,
    importComponentByKeyAsync: async () => {
      throw new Error('offline');
    },
    importComponentSetByKeyAsync: async () => {
      throw new Error('offline');
    },
    loadFontAsync: async () => {},
    mixed: Symbol('mixed'),
  } as unknown as FrameApi & LibraryApi;
  return { page: base.page, api };
}
const runner = (t: { page: FakePage; api: FrameApi & LibraryApi }) => ({
  page: t.page,
  flow: (b: Bundle, options = {}) =>
    buildFlow(t.api, t.page as unknown as FlowPage, b, options),
});
const fake = () => runner(placeholders());

const top = (page: FakePage, name: string) =>
  page.children.find((n) => n.name === name)!;
const reactionsOf = (page: FakePage) =>
  flatten(page.children).flatMap((n) => n.reactions as any[]);
const writes = (page: FakePage) =>
  flatten(page.children).reduce((n, node) => n + node.setReactionsCalls, 0);
const idsOf = (page: FakePage) =>
  new Map(page.children.map((n) => [n.name, n]));
const dangling = (page: FakePage) =>
  reactionsOf(page).filter(
    (r) =>
      r.actions[0].type === 'NODE' &&
      !attached(nodeWithId(r.actions[0].destinationId)),
  );
const interactions = (b: Bundle, kind: string) => {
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
const nodeFor = (page: FakePage, id: string, profile = profile0) =>
  flatten(page.children.filter((f) => f.data.dacProfile === profile)).find(
    (n) => n.data.dacId === id,
  )!;
const json = (value: unknown) =>
  JSON.stringify(value, (k, v) => (k === 'span' ? undefined : v));
const snap = (page: FakePage) =>
  JSON.stringify(page.children, (k, v) =>
    ['parent', 'overlaySettings'].includes(k) ? undefined : v,
  );
const stringProps = (els: ir.Element[]) => {
  const out: ir.Property[] = [];
  const visit = (list: ir.Element[]) =>
    list.forEach((el) => {
      Object.values(el.props).forEach(
        (p) => p.value.kind === 'string' && out.push(p),
      );
      visit(el.children);
    });
  visit(els);
  return out;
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
  const rows = profileNames.map((p) =>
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
  const target = (r: any) => nodeWithId(r.actions[0].destinationId)!.name;
  expect(
    new Set(
      reactionsOf(page).map(
        (r) =>
          `${r.trigger.type}:${r.actions[0].type}:${r.actions[0].navigation ?? ''}`,
      ),
    ),
  ).toEqual(
    new Set([
      'ON_CLICK:NODE:NAVIGATE',
      'ON_CLICK:NODE:OVERLAY',
      'ON_CLICK:BACK:',
    ]),
  );
  const push = interactions(bundle, 'go').find(
    (x) => (x.i.action as any).presentation === 'push',
  )!;
  expect(nodeFor(page, push.el.id).reactions[0]).toMatchObject({
    trigger: { type: 'ON_CLICK' },
    actions: [
      {
        type: 'NODE',
        navigation: 'NAVIGATE',
        transition: null,
        destinationId: top(
          page,
          `${(push.i.action as any).screen} · ${profile0}`,
        ).id,
      },
    ],
  });
  const sheet = interactions(bundle, 'go').find(
    (x) => (x.i.action as any).presentation === 'sheet',
  )!;
  const sheetReaction = nodeFor(page, sheet.el.id).reactions[0] as any;
  expect(target(sheetReaction)).toBe(`ContactSheet · ${profile0}`);
  expect(sheetReaction.actions[0].navigation).toBe('OVERLAY');
  const state = interactions(bundle, 'state').find(
    (x) => (x.i.action as any).state === 'saved',
  )!;
  expect(target(nodeFor(page, state.el.id).reactions[0])).toBe(
    `ListingDetail / saved · ${profile0}`,
  );
  const back = top(page, `ContactSheet · ${profile0}`).findAll(
    (n) => n.reactions.length > 0,
  )[0]!;
  expect((back.reactions[0] as any).actions).toEqual([
    expect.objectContaining({ type: 'BACK' }),
  ]);
});

test('the sheet and modal destinations are reported for the one-time overlay setup, never written', async () => {
  const { flow, page } = fake();
  const report = await flow(bundle);
  const sheets = report.overlays.filter((o) =>
    o.frame.startsWith('ContactSheet'),
  );
  expect(sheets).toHaveLength(profileNames.length);
  expect(
    sheets.every((o) => o.kind === 'sheet' && o.position === 'Bottom center'),
  ).toBe(true);
  expect(overlayTodo(report)).toHaveLength(report.overlays.length);
  expect(overlayTodo(report)[0]).toContain('Bottom center (sheet)');
  const frame = top(page, `ContactSheet · ${profile0}`);
  expect(frame.overlayPositionType).toBe('CENTER');
  expect(() => {
    (frame as any).overlayPositionType = 'BOTTOM_CENTER';
  }).toThrow();

  // The designer sets it in the Prototype panel once; re-export (including a rebuild) keeps it.
  frame.overlaySettings.position = 'BOTTOM_CENTER';
  const bg = { ...frame.overlaySettings, background: 'SOLID_COLOR' };
  frame.overlaySettings = bg;
  const same = await flow(bundle);
  expect(frame.overlaySettings).toEqual(bg);
  expect(
    overlayTodo(same).filter((l) => l.includes(`"ContactSheet · ${profile0}"`)),
  ).toEqual([]);
  const edited = copy();
  const sheetScreen = edited.ir.screens.find((s) => s.name === 'ContactSheet')!;
  (stringProps(sheetScreen.elements)[0]!.value as any).value = 'Edited';
  const rebuilt = await flow(edited);
  expect(rebuilt.updated).toContain(`ContactSheet · ${profile0}`);
  expect(top(page, `ContactSheet · ${profile0}`)).toBe(frame);
  expect(frame.overlaySettings).toEqual(bg);
});

test('modal and longpress: OVERLAY reaction with ON_PRESS, reported as Center', async () => {
  const b = copy();
  for (const x of interactions(b, 'go'))
    if ((x.i.action as any).presentation === 'sheet') {
      (x.i.action as any).presentation = 'modal';
      x.i.trigger = 'longpress';
    }
  const { flow, page } = fake();
  const report = await flow(b);
  const sheet = interactions(b, 'go').find(
    (x) => (x.i.action as any).presentation === 'modal',
  )!;
  expect(nodeFor(page, sheet.el.id).reactions[0]).toMatchObject({
    trigger: { type: 'ON_PRESS' },
    actions: [{ navigation: 'OVERLAY' }],
  });
  expect(
    report.overlays.every((o) => o.kind === 'modal' && o.position === 'Center'),
  ).toBe(true);
  expect(overlayTodo(report)).toEqual([]);
});

test('a frame opened as both sheet and modal lists both requests', async () => {
  const b = copy();
  const sheet = interactions(b, 'go').find(
    (x) => (x.i.action as any).presentation === 'sheet',
  )!;
  const other = structuredClone(sheet.i);
  (other.action as any).presentation = 'modal';
  const list = b.ir.screens.find((s) => s.name === 'ListingList')!.elements[0]!;
  list.interactions.push(other);
  const report = await fake().flow(b);
  const frames = report.overlays.filter(
    (o) => o.frame === `ContactSheet · ${profile0}`,
  );
  expect(frames.map((o) => o.kind).sort()).toEqual(['modal', 'sheet']);
});

test('the start screen is the flow starting point of every profile', async () => {
  const { flow, page } = fake();
  await flow(bundle);
  expect(page.flowStartingPoints).toEqual(
    profileNames.map((p) => ({
      nodeId: top(page, `ListingList · ${p}`).id,
      name: `ListingList · ${p}`,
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

test('re-export changes nothing: same nodes, no reaction or start writes, no duplicates', async () => {
  const { flow, page } = fake();
  const first = await flow(bundle);
  const nodes = [...page.children];
  const before = snap(page);
  const nodeCount = flatten(page.children).length;
  const startWrites = page.flowWrites;
  const callsBefore = writes(page);
  const second = await flow(bundle);
  page.children.forEach((n, i) => expect(n).toBe(nodes[i]));
  expect(flatten(page.children)).toHaveLength(nodeCount);
  expect(snap(page)).toBe(before);
  expect(writes(page)).toBe(callsBefore);
  expect(page.flowWrites).toBe(startWrites);
  expect(second.created).toEqual([]);
  expect(second.updated).toEqual([]);
  expect(second.unchanged).toHaveLength(first.created.length);
  expect(second.reactions).toBe(0);
});

test('reactions read back with legacy action and filled defaults compare equal; a changed target rewrites', async () => {
  const { flow, page } = fake();
  await flow(bundle);
  const node = flatten(page.children).find((n) => n.reactions.length)!;
  const stored = node.reactions[0] as any;
  expect(stored.action).toBeDefined();
  expect(stored.actions[0].resetScrollPosition).toBe(false);
  const calls = writes(page);
  await flow(bundle);
  expect(writes(page)).toBe(calls);
  // A designer retargeting a link in Figma is corrected on the next export.
  const goNode = flatten(page.children).find(
    (n) => (n.reactions[0] as any)?.actions[0].navigation === 'NAVIGATE',
  )!;
  const original = goNode.reactions;
  const other = page.children.find(
    (n) => n.id !== (goNode.reactions[0] as any).actions[0].destinationId,
  )!;
  goNode.reactions = [
    {
      ...(original[0] as any),
      actions: [
        { ...(original[0] as any).actions[0], destinationId: other.id },
      ],
    },
  ];
  await flow(bundle);
  expect(goNode.reactions).toEqual(original);
});

test('an edit rebuilds only the affected screen frames in place', async () => {
  const { flow, page } = fake();
  await flow(bundle);
  const nodes = idsOf(page);
  const positions = new Map(page.children.map((n) => [n.name, [n.x, n.y]]));
  const edited = copy();
  const list = edited.ir.screens.find((s) => s.name === 'ListingList')!;
  (stringProps(list.elements)[0]!.value as { value: string }).value =
    'Edited title';
  const report = await flow(edited);
  expect(report.updated.sort()).toEqual(
    profileNames.map((p) => `ListingList · ${p}`).sort(),
  );
  expect(report.created).toEqual([]);
  expect(report.unchanged.length).toBe(page.children.length - 3);
  for (const n of page.children) {
    expect(n).toBe(nodes.get(n.name));
    expect([n.x, n.y]).toEqual(positions.get(n.name));
  }
  expect(dangling(page)).toEqual([]);
});

// Frames (by name) whose resolved tree contains something matching.
const framesUsing = (b: Bundle, uses: (tree: string) => boolean) =>
  flowOrder(b).flatMap((item) =>
    uses(json(ir.applyState(item.screen, item.state)))
      ? item.screen.targets.map(
          (p) =>
            `${item.screen.name}${item.state === 'default' ? '' : ` / ${item.state}`} · ${p}`,
        )
      : [],
  );
const contentIds = (page: FakePage) =>
  new Map(page.children.map((n) => [n.name, n.children.map((c) => c.id)]));

test('a mapping used by one screen rebuilds only its frames', async () => {
  const names = Object.keys(bundle.figmaMapping!.components);
  const used = (name: string) =>
    framesUsing(
      bundle,
      (t) =>
        t.includes(`"kind":"native","type":"${name}"`) ||
        t.includes(`"type":"${name}","kind":"native"`),
    );
  const pick = names.find((n) => {
    const count = used(n).length;
    return count > 0 && count < flowOrder(bundle).length * profileNames.length;
  })!;
  expect(pick).toBeDefined();
  const { flow, page } = fake();
  await flow(bundle);
  const before = contentIds(page);
  const edited = copy();
  edited.figmaMapping!.components[pick]!.key = 'changed-key';
  const report = await flow(edited);
  expect(report.updated.sort()).toEqual(used(pick).sort());
  for (const [name, ids] of before)
    if (!used(pick).includes(name))
      expect(
        page.children.find((n) => n.name === name)!.children.map((c) => c.id),
      ).toEqual(ids);
});

test('a token used by some frames rebuilds only those; an unused token changes nothing', async () => {
  const usedBy = (path: string) => {
    const [category, ...rest] = path.split('.');
    return framesUsing(bundle, (t) =>
      t.includes(`"category":"${category}","name":"${rest.join('.')}"`),
    );
  };
  const total = flowOrder(bundle).length * profileNames.length;
  const token = bundle.ir.tokens!.find((t) => {
    const n = usedBy(t.path).length;
    return n > 0 && n < total && !t.path.startsWith('color.background');
  })!;
  expect(token).toBeDefined();
  const { flow } = fake();
  await flow(bundle);
  const unused = copy();
  unused.ir.tokens!.push({
    path: 'spacing.unused-by-any-screen',
    type: 'dimension',
    values: { light: { value: 1, unit: 'px' }, dark: { value: 1, unit: 'px' } },
  } as never);
  const none = await flow(unused);
  expect(none.updated).toEqual([]);
  expect(none.created).toEqual([]);
  const changed = copy();
  const entry = changed.ir.tokens!.find((t) => t.path === token.path)!;
  entry.values = {
    ...entry.values,
    // Bump the first number in the light value.
    light: JSON.parse(
      JSON.stringify(entry.values.light).replace(/\d+(\.\d+)?/, (m) =>
        String(Number(m) + 1),
      ),
    ),
  } as never;
  const report = await flow(changed);
  expect(report.updated.sort()).toEqual(usedBy(token.path).sort());
});

test('removed screens and states are deleted and reported; unrelated frames stay', async () => {
  const { flow, page } = fake();
  await flow(bundle);
  const nodes = idsOf(page);
  const cut = copy();
  cut.ir.screens = cut.ir.screens.filter((s) => s.name !== 'ContactSheet');
  const report = await flow(cut);
  expect(report.removed.sort()).toEqual(
    profileNames.map((p) => `ContactSheet · ${p}`).sort(),
  );
  expect(page.children.some((n) => n.name.startsWith('ContactSheet'))).toBe(
    false,
  );
  expect(nodes.get(`ContactSheet · ${profile0}`)!.removed).toBe(true);
  expect(top(page, `ListingList · ${profile0}`)).toBe(
    nodes.get(`ListingList · ${profile0}`),
  );
  expect(report.warnings.some((w) => w.includes('no frame'))).toBe(true);
  expect(dangling(page)).toEqual([]);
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
  expect(report.created).toHaveLength(profileNames.length);
  for (const [name, x] of before) expect(top(page, name).x).toBe(x);
  const row = page.children.filter((n) => n.data.dacProfile === profile0);
  const sheet = top(page, `ContactSheet · ${profile0}`);
  expect(sheet.x).toBeGreaterThanOrEqual(
    Math.max(...row.filter((n) => n !== sheet).map((n) => n.x + n.width)),
  );
});

test('the fake enforces Figma reaction rules', async () => {
  const { page } = fake();
  const a = new FakeNode();
  page.appendChild(a);
  const nested = new FakeNode();
  a.appendChild(nested);
  const ok = {
    trigger: { type: 'ON_CLICK' },
    actions: [
      {
        type: 'NODE',
        destinationId: a.id,
        navigation: 'SWAP',
        transition: null,
      },
    ],
  };
  await a.setReactionsAsync([ok]);
  await expect(a.setReactionsAsync([{ ...ok, actions: [] }])).rejects.toThrow(
    'at least one action',
  );
  await expect(
    a.setReactionsAsync([{ ...ok, trigger: { type: 'TAP' } }]),
  ).rejects.toThrow('trigger');
  await expect(
    a.setReactionsAsync([
      { ...ok, actions: [{ ...ok.actions[0], destinationId: nested.id }] },
    ]),
  ).rejects.toThrow('top-level');
  await expect(
    a.setReactionsAsync([
      {
        ...ok,
        actions: [{ ...ok.actions[0], transition: { type: 'DISSOLVE' } }],
      },
    ]),
  ).rejects.toThrow('transition');
  expect(() => {
    page.flowStartingPoints = [{ nodeId: nested.id, name: 'x' }];
  }).toThrow('starting point');
});

// Real library instances and editable slots, from the DES-38/44 fake.
const libraryRun = (b: Bundle = bundle) => {
  const t = library(b);
  return { ...runner(t), t };
};

test('library instances carry the reactions, including children placed into editable slots', async () => {
  const { flow, page } = libraryRun();
  const report = await flow(bundle);
  expect(report.placeholders).toBe(0);
  expect(report.instances).toBeGreaterThan(30);
  const reacting = flatten(page.children).filter(
    (n) => n.reactions.length && n.data.dacId,
  );
  expect(reacting.length).toBeGreaterThan(0);
  expect(reacting.some((n) => n.type === 'INSTANCE')).toBe(true);
  // Buttons inside the Sheet's editable slot are instances with BACK links.
  const sheet = flatten([top(page, `ContactSheet · ${profile0}`)]).find(
    (n) => n.data.dacComponent === 'Sheet',
  )!;
  const inSlot = sheet.findAll(
    (n) => n.data.dacComponent === 'Button' && n.reactions.length > 0,
  );
  expect(inSlot.length).toBeGreaterThan(0);
  expect(
    inSlot.every(
      (n) =>
        n.type === 'INSTANCE' &&
        (n.reactions[0] as any).actions[0].type === 'BACK',
    ),
  ).toBe(true);
  expect(dangling(page)).toEqual([]);
});

test('library instances keep their own interactions; unchanged re-export writes nothing; an edit relinks the rebuilt screen', async () => {
  const { flow, page } = libraryRun();
  await flow(bundle);
  const sheetFrame = top(page, `ContactSheet · ${profile0}`);
  const sheet = flatten([sheetFrame]).find(
    (n) => n.data.dacComponent === 'Sheet',
  )!;
  // Interactions that ship inside the library component or on an instance with no DAC link.
  const libraryOwn = {
    trigger: { type: 'ON_CLICK' },
    actions: [{ type: 'BACK' }],
  };
  sheet.reactions = [libraryOwn];
  const wrapper = sheet.children[0]!;
  wrapper.reactions = [libraryOwn];
  const calls = writes(page);
  const nodes = idsOf(page);
  const unchanged = await flow(bundle);
  expect(unchanged.updated).toEqual([]);
  expect(writes(page)).toBe(calls);
  expect(sheet.reactions).toEqual([libraryOwn]);
  expect(wrapper.reactions).toEqual([libraryOwn]);

  // Editing ListingList leaves the Sheet instance and its library reactions alone.
  const unrelated = copy();
  (
    stringProps(
      unrelated.ir.screens.find((s) => s.name === 'ListingList')!.elements,
    )[0]!.value as any
  ).value = 'Edited';
  await flow(unrelated);
  expect(flatten([top(page, `ContactSheet · ${profile0}`)])).toContain(sheet);
  expect(sheet.reactions).toEqual([libraryOwn]);

  // Editing the sheet screen rebuilds its instances and relinks them; links into it stay valid.
  const edited = copy();
  (
    stringProps(
      edited.ir.screens.find((s) => s.name === 'ContactSheet')!.elements,
    )[0]!.value as any
  ).value = 'Edited sheet';
  const report = await flow(edited);
  expect(report.updated).toContain(`ContactSheet · ${profile0}`);
  expect(top(page, `ContactSheet · ${profile0}`)).toBe(
    nodes.get(`ContactSheet · ${profile0}`),
  );
  const fresh = flatten([top(page, `ContactSheet · ${profile0}`)]).filter(
    (n) => n.data.dacComponent === 'Button' && n.reactions.length,
  );
  expect(fresh.length).toBeGreaterThan(0);
  expect(fresh.every((n) => n.type === 'INSTANCE')).toBe(true);
  const opener = interactions(bundle, 'go').find(
    (x) => (x.i.action as any).presentation === 'sheet',
  )!;
  expect(
    (nodeFor(page, opener.el.id).reactions[0] as any).actions[0].destinationId,
  ).toBe(top(page, `ContactSheet · ${profile0}`).id);
  expect(dangling(page)).toEqual([]);
  // A second run after the edit is quiet again.
  const quiet = writes(page);
  await flow(edited);
  expect(writes(page)).toBe(quiet);
});

test('flow frames start after unrelated content and retain designer positions', async () => {
  const source = copy();
  const target = placeholders();
  const existing = new FakeNode();
  existing.x = 2000;
  existing.width = 700;
  target.page.appendChild(existing);
  const report = await buildFlow(
    target.api,
    target.page as unknown as FlowPage,
    source,
  );
  expect(Math.min(...report.frames.map((f) => f.x))).toBe(2780);
  report.frames[0]!.x = -500;
  await buildFlow(target.api, target.page as unknown as FlowPage, source, {
    force: true,
  });
  expect(report.frames[0]!.x).toBe(-500);
});

test.each(['sheet', 'modal'] as const)(
  'overlay %s sizing updates existing frames when presentation changes',
  async (presentation) => {
    const source = copy();
    const origin = source.ir.screens[0]!;
    const destination = source.ir.screens[1]!;
    const clear = (elements: ir.Element[]) => {
      for (const el of elements) {
        el.interactions = [];
        clear(el.children);
      }
    };
    for (const screen of source.ir.screens) {
      clear(screen.elements);
      for (const state of screen.states)
        clear(state.effects.map((e) => e.element));
    }
    const element = origin.elements[0]!;
    const target = placeholders();
    const first = await buildFlow(
      target.api,
      target.page as unknown as FlowPage,
      source,
    );
    const frame = first.frames.find(
      (f) => f.getPluginData('dacScreen') === destination.name,
    )!;
    expect(frame.layoutSizingVertical).toBe('FIXED');
    element.interactions.push({
      trigger: 'tap',
      action: { kind: 'go', screen: destination.name, presentation },
      span: element.span,
    } as ir.Element['interactions'][number]);
    const next = await buildFlow(
      target.api,
      target.page as unknown as FlowPage,
      source,
    );
    expect(next.updated).toContain(frame.name);
    expect(next.frames).toContain(frame);
    expect(frame).toMatchObject({
      fills: [],
      paddingTop: 0,
      paddingBottom: 0,
      layoutSizingVertical: 'HUG',
      layoutSizingHorizontal: presentation === 'modal' ? 'HUG' : 'FIXED',
    });
    expect(frame.width).toBe(
      source.ir.profiles.find(
        (p) => p.name === frame.getPluginData('dacProfile'),
      )!.viewport.width,
    );
  },
);

test('re-exporting an overlay as push restores full-screen sizing', async () => {
  const source = copy();
  const origin = source.ir.screens[0]!;
  const destination = source.ir.screens[1]!;
  const profile = source.ir.profiles[0]!;
  const clear = (elements: ir.Element[]) => {
    for (const el of elements) {
      el.interactions = [];
      clear(el.children);
    }
  };
  for (const screen of source.ir.screens) {
    clear(screen.elements);
    for (const state of screen.states)
      clear(state.effects.map((effect) => effect.element));
  }
  const element = origin.elements[0]!;
  element.interactions.push({
    trigger: 'tap',
    action: { kind: 'go', screen: destination.name, presentation: 'sheet' },
    span: element.span,
  });
  const target = placeholders();
  const first = await buildFlow(
    target.api,
    target.page as unknown as FlowPage,
    source,
  );
  const frame = first.frames.find(
    (candidate) => candidate.getPluginData('dacScreen') === destination.name,
  )!;
  expect(frame).toMatchObject({
    fills: [],
    paddingTop: 0,
    paddingBottom: 0,
    paddingLeft: 0,
    paddingRight: 0,
    layoutSizingVertical: 'HUG',
  });
  element.interactions[0]!.action = {
    kind: 'go',
    screen: destination.name,
    presentation: 'push',
  };
  const next = await buildFlow(
    target.api,
    target.page as unknown as FlowPage,
    source,
  );
  expect(next.updated).toContain(frame.name);
  expect(frame).toMatchObject({
    fills: [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }],
    paddingTop: profile.safeArea.top,
    paddingBottom: profile.safeArea.bottom,
    paddingLeft: profile.safeArea.leading,
    paddingRight: profile.safeArea.trailing,
    layoutSizingVertical: 'FIXED',
  });
});
