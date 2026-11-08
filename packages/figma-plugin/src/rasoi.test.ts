import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compile } from '@dac/compiler';
import { buildBundle } from './index.js';
import { buildFlow, type FlowPage } from './flow.js';
import {
  FakeComponent,
  FakeInstance,
  FakeNode,
  FakeSet,
  flatten,
  library,
} from './figma-fake.js';

const root = new URL('../../../examples/rasoi/', import.meta.url);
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

// Independent copy of the published Figma library (names, types and options), not derived from figma.json.
const bool = ['false', 'true'];
interface Def {
  key: string;
  axes?: Record<string, string[]>;
  props?: Record<string, 'TEXT' | 'BOOLEAN' | 'INSTANCE_SWAP'>;
  slot?: string;
  exposed?: Record<string, string>;
}
const defs: Record<string, Def> = {
  AppButton: {
    key: 'c2e5344412371ff4d48e1e315e9548fd5d7f4ddf',
    axes: {
      Variant: ['Primary', 'Secondary', 'Text', 'Destructive'],
      State: ['Enabled', 'Disabled', 'Loading'],
    },
    props: {
      'Label#10:0': 'TEXT',
      'Show icon#124:86': 'BOOLEAN',
      'Icon#124:99': 'INSTANCE_SWAP',
    },
  },
  AppText: {
    key: 'a26a6650d55036010969ca409d429b4cdc60429a',
    axes: { Style: ['Display', 'Title', 'Body', 'Label', 'Caption'] },
    props: { 'Text#10:13': 'TEXT' },
  },
  ExpiryChip: {
    key: '990a37555f2c627bfb2fde5003fedc8e871d6e51',
    axes: { Freshness: ['Fresh', 'Use soon', 'Expired'] },
    props: { 'Label#10:19': 'TEXT' },
  },
  AmountText: {
    key: 'ba61f67d9c0aa7cd4b06ddd38fda7fc1bef602c9',
    axes: { Tone: ['Neutral', 'Owed to you', 'You owe'] },
    props: { 'Amount#124:3': 'TEXT' },
  },
  MemberAvatar: {
    key: 'e44810d06955c8135418d406fb6b15e8fb55df05',
    axes: { Size: ['Small', 'Medium'] },
    props: { 'Initials#10:23': 'TEXT' },
  },
  AppTextField: {
    key: '0699c30819d55a6a90eaf85d03386f03abafb60a',
    axes: { State: ['Empty', 'Filled', 'Focused', 'Error', 'Disabled'] },
    props: {
      'Label#124:7': 'TEXT',
      'Value#124:13': 'TEXT',
      'Supporting text#124:19': 'TEXT',
      'Show supporting text#124:25': 'BOOLEAN',
    },
  },
  AppCard: {
    key: '005fb5d3d011ed82b4a6c3e9f4a9cf5e46ae9c7f',
    axes: { Kind: ['Static', 'Clickable'] },
    slot: 'Content',
  },
  NoticeBanner: {
    key: '5395a6de317b904e11b4e7c2c3bc4ee6609fa66b',
    axes: { Tone: ['Info', 'Warning', 'Danger'] },
    props: { 'Title#11:0': 'TEXT', 'Message#11:4': 'TEXT' },
  },
  ApprovalBanner: {
    key: '765922fc652611ad82a1ab0f6b8fac441ebd4046',
    axes: { State: ['Pending', 'Approved', 'Changes requested'] },
    props: { 'Message#11:8': 'TEXT' },
  },
  ChoiceChip: {
    key: '50bbab2af93d343e673fd823ae986794c018f9ed',
    axes: { Selected: bool },
    props: { 'Label#11:12': 'TEXT' },
  },
  MemberChip: {
    key: '42712e886315050078a6eb75cd4604f436307a5b',
    axes: { Selected: bool },
    props: { 'Name#11:15': 'TEXT' },
  },
  SplitSelector: {
    key: '33d7a00fba62259e9876f48b0627edbd29165e4c',
    axes: { Selected: ['One person', 'Equal', 'By quantity'] },
  },
  QuantityStepper: {
    key: '48d7dd897b0ce5780718aa5e78cbd1ee992bc593',
    axes: { 'At minimum': bool },
    props: { 'Value#11:18': 'TEXT' },
  },
  PantryItemRow: {
    key: '7e3abc6259d3936581686e7d5c997f6359b3df5d',
    axes: { Freshness: ['Fresh', 'Use soon', 'Expired'] },
    props: { 'Name#124:31': 'TEXT', 'Detail#124:35': 'TEXT' },
    exposed: { ExpiryChip: 'ExpiryChip' },
  },
  BillLineRow: {
    key: 'be954ae73e96102b1df29bba8f487bf184ddd775',
    axes: { Tagged: bool },
    props: {
      'Name#124:39': 'TEXT',
      'Split summary#124:42': 'TEXT',
      'Tag#124:45': 'TEXT',
    },
    exposed: { AmountText: 'AmountText' },
  },
  FileRow: {
    key: '1f65218aa97d33dd30a6c09850311e15f986adec',
    axes: { Removable: bool },
    props: { 'Name#124:48': 'TEXT', 'Detail#124:51': 'TEXT' },
  },
  AppTopBar: {
    key: '40bc897301f538e051758baa06496b81f03dd357',
    axes: { Back: bool },
    props: { 'Title#124:0': 'TEXT' },
  },
  AppBottomBar: {
    key: '9c3f13f9d0f724883a15aa0bd1a0865bb37a4cf3',
    axes: { Selected: ['Kitchen', 'Pantry', 'Bills', 'Balances'] },
  },
  ConfirmDialog: {
    key: '6c41b92442f5ed04fd4df64062941fc363d92f41',
    axes: { Destructive: ['true', 'false'] },
    props: { 'Title#124:54': 'TEXT', 'Message#124:57': 'TEXT' },
    exposed: { 'Cancel button': 'Button', 'Confirm button': 'Button' },
  },
  AppBottomSheet: {
    key: '9bbdfa38b304e505105403df2b7234a0fb526d41',
    props: { 'Title#124:78': 'TEXT' },
    slot: 'Content',
  },
  StateViews: {
    key: '6ff50cbf1abd238245a42afa084fc089fe479991',
    axes: { State: ['Loading', 'Empty', 'Error'] },
    props: {
      'Title#124:66': 'TEXT',
      'Message#124:70': 'TEXT',
      'Show action#124:74': 'BOOLEAN',
    },
  },
  AppScaffold: {
    key: 'a5c1ba1d6040a5ecc0bb65026138cf733bc5e578',
    axes: { Bars: ['true', 'false'] },
    slot: 'Content',
  },
};
// Nested library parts that only exist as exposed instances; same shape as the top-level defs.
const nested: Record<string, Def> = {
  Button: {
    key: 'nested-button',
    props: { 'Label#10:0': 'TEXT' },
  },
};
const addIcon = '2ccf62ed817a466db7321977471eb4cc1e632199';
const iconKeys = [
  '19249fd6191a72e5d24b534fb26c043b960196d0',
  'e54d89095e9ed883eed8800ce0cbb6587bbed955',
  'a2a80109bcecbacd25cb042cfb9505437f93e0b3',
  '01f7643f00ae35b0e8b02a19bf0f70a883d0916c',
  addIcon,
  '9ab6627ab880402f33a9906d784bcd98eb888320',
];

const properties = (def: Def) =>
  Object.fromEntries(
    Object.entries(def.props ?? {}).map(([name, type]) => [
      name,
      {
        type,
        value:
          type === 'BOOLEAN' ? false : type === 'INSTANCE_SWAP' ? 'id:x' : '',
      },
    ]),
  );
const combos = (axes: Record<string, string[]>) =>
  Object.entries(axes).reduce<Record<string, string>[]>(
    (all, [axis, options]) =>
      all.flatMap((c) => options.map((o) => ({ ...c, [axis]: o }))),
    [{}],
  );
function build(def: Def, children: Record<string, FakeInstance>) {
  const make = (variant: Record<string, string>) => {
    const c = new FakeComponent(def.key, variant, properties(def));
    c.textFonts = [];
    c.slotName = def.slot;
    const create = c.createInstance.bind(c);
    c.createInstance = () => {
      const instance = create();
      if (def.slot) {
        const slot = instance.findOne((node) => node.type === 'SLOT')!;
        const sample = new FakeNode();
        sample.name = 'Library sample';
        slot.appendChild(sample);
      }
      const add = (parent: FakeNode, name: string, child = new FakeNode()) => {
        child.name = name;
        child.parent = parent;
        parent.children.push(child);
        return child;
      };
      if (def === defs.AppBottomBar)
        for (const tab of ['Kitchen', 'Pantry', 'Bills', 'Balances'])
          add(instance, `item/${tab}`);
      if (def === defs.AppTopBar && variant.Back === 'true')
        add(instance, 'back');
      const actions =
        def === defs.ConfirmDialog ? add(instance, 'actions') : undefined;
      for (const [name, part] of Object.entries(def.exposed ?? {})) {
        const nestedInstance = children[part]!.main.createInstance();
        nestedInstance.name = name;
        instance.exposedInstances.push(nestedInstance);
        if (actions) add(actions, name, nestedInstance);
      }
      return instance;
    };
    return c;
  };
  return def.axes ? new FakeSet(combos(def.axes).map(make)) : make({});
}

async function exportRasoi(exportBundle = bundle) {
  const target = library(bundle);
  target.entries.clear();
  const parts: Record<string, FakeInstance> = {};
  for (const [name, def] of Object.entries({ ...nested, ...defs })) {
    const entry = build(def, parts);
    target.entries.set(def.key, entry);
    const first = entry instanceof FakeSet ? entry.children[0]! : entry;
    // Nested parts and chips/amounts the exposed layers are built from.
    if (name === 'ExpiryChip' || name === 'AmountText' || name === 'Button')
      parts[name] = first.createInstance();
  }
  for (const key of iconKeys)
    target.entries.set(key, new FakeComponent(key, {}, {}));
  const report = await buildFlow(
    target.api,
    target.page as unknown as FlowPage,
    exportBundle,
  );
  return { report, page: target.page, api: target.api };
}
const frame = (
  page: Awaited<ReturnType<typeof exportRasoi>>['page'],
  screen: string,
  state = 'default',
) =>
  page.children.find(
    (n) => n.data.dacScreen === screen && n.data.dacState === state,
  )!;
const instances = (node: ReturnType<typeof frame>) =>
  flatten([node]).filter((n): n is FakeInstance => n.type === 'INSTANCE');
const prop = (i: FakeInstance, name: string) =>
  i.componentProperties[name]?.value;

test('every Rasoi element becomes a library instance against the published Figma definitions', async () => {
  const { report, page } = await exportRasoi();
  expect(report.fallbacks).toEqual([]);
  expect(report.placeholders).toBe(0);
  expect(report.instances).toBeGreaterThan(50);
  expect(
    instances({ children: page.children } as never).filter((i) => i.data.dacId),
  ).toHaveLength(report.instances);
});

test('BillDetail approved state selects State=Approved over the Pending variant default', async () => {
  const { page } = await exportRasoi();
  const banner = (state: string) =>
    instances(frame(page, 'BillDetail', state)).find(
      (i) => 'Message#11:8' in i.componentProperties,
    )!;
  expect(prop(banner('default'), 'State')).toBe('Pending');
  expect(prop(banner('default'), 'Message#11:8')).toBe('2 of 3 approved');
  expect(prop(banner('approved'), 'State')).toBe('Approved');
  expect(prop(banner('approved'), 'Message#11:8')).toBe('3 of 3 approved');
});

test('enum, bool and icon props translate to exact Figma options', async () => {
  const { page } = await exportRasoi();
  const of = (screen: string, component: string) =>
    instances(frame(page, screen)).filter(
      (i) => i.main.key === defs[component]!.key,
    );
  expect(prop(of('BillDetail', 'SplitSelector')[0]!, 'Selected')).toBe('Equal');
  expect(prop(of('BillDetail', 'AppTopBar')[0]!, 'Back')).toBe('true');
  const button = of('BillDetail', 'AppButton')[0]!;
  expect(prop(button, 'State')).toBe('Enabled');
  expect(prop(button, 'Icon#124:99')).toBe(`id:${addIcon}:{}`);
  expect(
    ['Pantry', 'Bills', 'Balances'].map((s) =>
      prop(of(s, 'AppBottomBar')[0]!, 'Selected'),
    ),
  ).toEqual(['Pantry', 'Bills', 'Balances']);
});

test('nested labels, amounts and dialog buttons are set on exposed instances', async () => {
  const { page } = await exportRasoi();
  const nestedOf = (screen: string, layer: string) =>
    instances(frame(page, screen)).flatMap((i) =>
      i.exposedInstances.filter((n) => n.name === layer),
    );
  const chips = nestedOf('Pantry', 'ExpiryChip');
  expect(chips.length).toBeGreaterThan(0);
  for (const chip of chips) expect(prop(chip, 'Label#10:19')).not.toBe('');
  const amounts = nestedOf('BillDetail', 'AmountText');
  expect(amounts.map((a) => prop(a, 'Amount#124:3'))).toEqual([
    '₹284.00',
    '₹68.00',
    '₹312.50',
  ]);
  const dialog = instances(frame(page, 'DeleteBill')).filter(
    (i) => i.exposedInstances.length,
  )[0]!;
  expect(
    Object.fromEntries(
      dialog.exposedInstances.map((n) => [n.name, prop(n, 'Label#10:0')]),
    ),
  ).toEqual({ 'Cancel button': 'Cancel', 'Confirm button': 'Delete' });
  const gaps = flatten(page.children).flatMap((n) =>
    n.data.dacGap ? [n.data.dacGap] : [],
  );
  expect(gaps).toEqual([]);
});

test('Rasoi slots replace samples and column bill rows stretch', async () => {
  const { page } = await exportRasoi();
  const all = flatten(page.children);
  const cards = all.filter((n) => n.data.dacComponent === 'AppCard');
  expect(cards.length).toBeGreaterThan(0);
  for (const card of cards) {
    const slot = card.findOne((n) => n.type === 'SLOT')!;
    expect(slot.children.length).toBeGreaterThan(0);
    expect(slot.children.every((n) => n.name !== 'Library sample')).toBe(true);
  }
  const rows = all.filter((n) => n.data.dacComponent === 'BillLineRow');
  expect(rows.length).toBeGreaterThan(0);
  for (const row of rows) expect(row.horizontal).toBe('FILL');
});

test('registered loading state and back icon import as library properties', async () => {
  const result = compile([
    ...files,
    {
      path: 'screens/Registry.dac',
      source:
        'use rasoi-ds@1.0\nscreen Registry\n  targets: [android/compact]\n  AppButton\n    label: "Wait"\n    status: loading\n    icon: back\n',
    },
  ]);
  expect(result.diagnostics).toEqual([]);
  const { page } = await exportRasoi(
    buildBundle(result.project!, result.figmaMapping!),
  );
  const button = instances(frame(page, 'Registry'))[0]!;
  expect(prop(button, 'State')).toBe('Loading');
  expect(prop(button, 'Icon#124:99')).toBe(
    'id:9ab6627ab880402f33a9906d784bcd98eb888320:{}',
  );
});

test('Rasoi tabs, dialog buttons and Back=true arrow own their descendant reactions', async () => {
  const { page, report } = await exportRasoi();
  expect(report.interactionGaps).toEqual([]);
  for (const screen of ['Pantry', 'Bills', 'Balances']) {
    const bar = instances(frame(page, screen)).find(
      (i) => i.main.key === defs.AppBottomBar!.key,
    )!;
    expect(bar.reactions).toEqual([]);
    for (const destination of ['Pantry', 'Bills', 'Balances']) {
      const part = bar.children.find((n) => n.name === `item/${destination}`)!;
      if (screen === destination) expect(part.reactions).toEqual([]);
      else
        expect(part.reactions).toMatchObject([
          {
            actions: [
              {
                type: 'NODE',
                navigation: 'NAVIGATE',
                destinationId: frame(page, destination).id,
              },
            ],
          },
        ]);
    }
  }
  const dialog = instances(frame(page, 'DeleteBill')).find(
    (i) => i.main.key === defs.ConfirmDialog!.key,
  )!;
  expect(dialog.reactions).toEqual([]);
  expect(
    dialog.findOne((n) => n.name === 'Cancel button')!.reactions,
  ).toMatchObject([{ actions: [{ type: 'BACK' }] }]);
  expect(
    dialog.findOne((n) => n.name === 'Confirm button')!.reactions,
  ).toMatchObject([
    { actions: [{ type: 'NODE', destinationId: frame(page, 'Bills').id }] },
  ]);
  const top = instances(frame(page, 'BillDetail')).find(
    (i) => i.main.key === defs.AppTopBar!.key,
  )!;
  expect(prop(top, 'Back')).toBe('true');
  expect(top.reactions).toEqual([]);
  expect(top.findOne((n) => n.name === 'back')!.reactions).toMatchObject([
    { actions: [{ type: 'BACK' }] },
  ]);
});

test('part cleanup runs on unchanged frames and does not clear unowned library reactions', async () => {
  const { page, api } = await exportRasoi();
  const bar = instances(frame(page, 'Pantry')).find(
    (i) => i.main.key === defs.AppBottomBar!.key,
  )!;
  const bills = bar.children.find((n) => n.name === 'item/Bills')!;
  const kitchen = bar.children.find((n) => n.name === 'item/Kitchen')!;
  await kitchen.setReactionsAsync([
    { trigger: { type: 'ON_CLICK' }, actions: [{ type: 'BACK' }] },
  ]);
  // Simulate a previously authored part link no longer present in the desired IR.
  await bills.setReactionsAsync([]);
  bills.setPluginData('dacReactions', '');
  const obsolete = new FakeNode();
  obsolete.name = 'old layer';
  obsolete.parent = bar;
  bar.children.push(obsolete);
  await obsolete.setReactionsAsync([
    { trigger: { type: 'ON_CLICK' }, actions: [{ type: 'BACK' }] },
  ]);
  obsolete.setPluginData('dacReactions', '1');
  const report = await buildFlow(api, page as unknown as FlowPage, bundle);
  expect(report.updated).toEqual([]);
  expect(obsolete.reactions).toEqual([]);
  expect(kitchen.reactions).toHaveLength(1);
  expect(bills.reactions).toHaveLength(1);
  const result = compile(
    files.map((f) =>
      f.path === 'screens/Pantry.dac'
        ? {
            ...f,
            source: f.source.replace('      on tap bills: go Bills\n', ''),
          }
        : f,
    ),
  );
  expect(result.diagnostics).toEqual([]);
  await buildFlow(
    api,
    page as unknown as FlowPage,
    buildBundle(result.project!, result.figmaMapping!),
  );
  const next = instances(frame(page, 'Pantry')).find(
    (i) => i.main.key === defs.AppBottomBar!.key,
  )!;
  expect(next.children.find((n) => n.name === 'item/Bills')!.reactions).toEqual(
    [],
  );
});

test.each(['missing', 'ambiguous', 'hidden', 'unmapped'] as const)(
  'part %s target reports an interaction gap without a root reaction',
  async (mode) => {
    const { page, api } = await exportRasoi();
    const bar = instances(frame(page, 'Pantry')).find(
      (i) => i.main.key === defs.AppBottomBar!.key,
    )!;
    const layer = bar.children.find((n) => n.name === 'item/Bills')!;
    const modified = structuredClone(bundle);
    if (mode === 'unmapped')
      delete modified.figmaMapping!.components.AppBottomBar!.parts!.bills;
    else if (mode === 'missing') layer.name = 'renamed';
    else if (mode === 'hidden') Object.assign(layer, { visible: false });
    else {
      const extra = new FakeNode();
      extra.name = layer.name;
      extra.parent = bar;
      bar.children.push(extra);
    }
    // A mapping-only change rebuilds the frame; missing/ambiguous/hidden cases exercise the unchanged path.
    const report = await buildFlow(api, page as unknown as FlowPage, modified);
    expect(report.interactionGaps).toContainEqual(
      expect.objectContaining({ part: 'bills' }),
    );
    const current = instances(frame(page, 'Pantry')).find(
      (i) => i.main.key === defs.AppBottomBar!.key,
    )!;
    expect(current.reactions).toEqual([]);
    expect(report.warnings.join(' ')).toContain('interaction gap');
  },
);

test('mapping-only edits rebuild the affected frame and retarget part reactions', async () => {
  const { page, api } = await exportRasoi();
  const modified = structuredClone(bundle);
  modified.figmaMapping!.components.AppBottomBar!.parts!.bills!.path = [
    'item/Kitchen',
  ];
  const report = await buildFlow(api, page as unknown as FlowPage, modified);
  expect(report.updated.some((name) => name.includes('Pantry'))).toBe(true);
  const bar = instances(frame(page, 'Pantry')).find(
    (i) => i.main.key === defs.AppBottomBar!.key,
  )!;
  expect(bar.children.find((n) => n.name === 'item/Bills')!.reactions).toEqual(
    [],
  );
  expect(
    bar.children.find((n) => n.name === 'item/Kitchen')!.reactions,
  ).toHaveLength(1);
});

test('multiple triggers on a part are grouped on the resolved descendant', async () => {
  const result = compile(
    files.map((file) =>
      file.path === 'screens/Pantry.dac'
        ? { ...file, source: file.source + '      on longpress bills: back\n' }
        : file,
    ),
  );
  expect(result.diagnostics).toEqual([]);
  const { page, report } = await exportRasoi(
    buildBundle(result.project!, result.figmaMapping!),
  );
  expect(report.interactionGaps).toEqual([]);
  const bar = instances(frame(page, 'Pantry')).find(
    (i) => i.main.key === defs.AppBottomBar!.key,
  )!;
  expect(
    bar.children.find((n) => n.name === 'item/Bills')!.reactions,
  ).toMatchObject([
    { trigger: { type: 'ON_CLICK' } },
    { trigger: { type: 'ON_PRESS' }, actions: [{ type: 'BACK' }] },
  ]);
});
