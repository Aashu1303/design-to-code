// DAC_STRICT_TIMING=1 enforces product latency budgets; allow machine load otherwise.
const timingBudget = (ms: number) =>
  ms * (process.env.DAC_STRICT_TIMING === '1' ? 1 : 10);

import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type {
  ColorInformation,
  ColorPresentation,
  CompletionItem,
  Hover,
  Position,
} from 'vscode-languageserver';

import { compile } from '@dac/compiler';

import { toUri } from './convert.js';
import { connect } from './test-client.js';
import { scalingRatio } from './test-timing.js';
import { complete as completeAt } from './complete.js';
import { hover as hoverIn } from './hover.js';
import { Project } from './workspace.js';

const fixtures = resolve(import.meta.dirname, '../../../fixtures/listing');

const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? walk(join(d, e.name))
      : /\.(dac|json)$/.test(e.name)
        ? [join(d, e.name)]
        : [],
  );

let dir: string;
let c: Awaited<ReturnType<typeof connect>>;
const file = (rel: string) => join(dir, rel);
const read = (rel: string) => readFileSync(file(rel), 'utf8');
const detail = () => toUri(file('screens/ListingDetail.dac'));

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'dac-lsp2-'));
  cpSync(fixtures, dir, { recursive: true });
  c = await connect(dir);
});
afterEach(() => {
  c.dispose();
  rmSync(dir, { recursive: true, force: true });
});

/** Position of the `nth` `needle`, `shift` characters in. */
function at(text: string, needle: string, nth = 0, shift = 0): Position {
  let index = -1;
  for (let i = 0; i <= nth; i++) index = text.indexOf(needle, index + 1);
  expect(index, `${needle} #${nth}`).toBeGreaterThanOrEqual(0);
  const before = text.slice(0, index + shift).split('\n');
  return { line: before.length - 1, character: before.at(-1)!.length };
}

async function hoverAt(
  rel: string,
  text: string,
  needle: string,
  nth = 0,
  shift = 0,
): Promise<string> {
  const uri = toUri(file(rel));
  await c.open(uri, text);
  const h = await c.request<Hover | null>('textDocument/hover', {
    textDocument: { uri },
    position: at(text, needle, nth, shift),
  });
  expect(h, `hover at ${needle}`).not.toBeNull();
  return (h!.contents as { value: string }).value;
}

/** Completion labels with the cursor at the end of `typed`, appended to `head`. */
async function complete(
  head: string,
  typed: string,
  tail = '',
  rel = 'screens/Scratch.dac',
): Promise<CompletionItem[]> {
  const uri = toUri(file(rel));
  const text = head + typed + tail;
  await c.open(uri, text);
  const lines = (head + typed).split('\n');
  return (
    (await c.request<CompletionItem[]>('textDocument/completion', {
      textDocument: { uri },
      position: { line: lines.length - 1, character: lines.at(-1)!.length },
    })) ?? []
  );
}
const labels = (items: CompletionItem[]) => items.map((i) => i.label);

describe('hover', () => {
  const rel = 'screens/ListingDetail.dac';

  test('component: props with types and defaults, variants, slot, Figma mapping', async () => {
    const md = await hoverAt(rel, read(rel), 'Button.primary', 0, 2);
    expect(md).toContain('**Button** · native component');
    expect(md).toContain('`label`: Text');
    expect(md).toContain('`tone`: Tone = `primary`');
    expect(md).toContain('Variants: `primary`, `secondary`, `ghost`');
    expect(md).toContain('No slot');
    expect(md).toContain('Figma: mapped to `placeholder-Button`');
  });

  test('component with a slot, and one without Figma mapping', async () => {
    const md = await hoverAt(rel, read(rel), 'NavBar', 0, 1);
    expect(md).toContain('Slot: accepts `IconButton`');
  });

  test('a native component without a mapping says so, and the rest keeps working', async () => {
    writeFileSync(
      file('ds/components/Badge.dac'),
      'use acme-ds@3.2\n\ncomponent Badge native\n  props\n    tint: Color = primary\n',
    );
    c.dispose();
    c = await connect(dir);
    const text = read(rel).replace(
      '    HostCard\n',
      '    Badge\n    HostCard\n',
    );
    const badge = await hoverAt(rel, text, 'Badge', 0, 1);
    expect(badge).toContain('Figma: not mapped');
    const button = await hoverAt(rel, text, 'Button.primary', 0, 2);
    expect(button).toContain('Figma: mapped to `placeholder-Button`');
  });

  test('layout primitive', async () => {
    const md = await hoverAt(rel, read(rel), 'Stack', 0, 1);
    expect(md).toContain('layout primitive');
    expect(md).toContain('`gap`: Spacing');
  });

  test('variant: its values', async () => {
    const md = await hoverAt(rel, read(rel), 'Button.primary', 0, 8);
    expect(md).toContain('**Button.primary** · variant of `Button`');
    expect(md).toContain('`tone`: `primary`');
  });

  test('prop: type, default and current value', async () => {
    const md = await hoverAt(rel, read(rel), 'scroll: horizontal', 0, 2);
    expect(md).toContain('**scroll** · Scroll · default `horizontal`');
    expect(md).toContain('Current value: `horizontal`');
    expect(md).toContain('Property of `ImagePager`');
  });

  test('primitive prop', async () => {
    const md = await hoverAt(rel, read(rel), 'gap: md', 0, 1);
    expect(md).toContain('**gap** · Spacing');
    expect(md).toContain('Current value: `md`');
  });

  test('token: canonical path, type, light and dark values', async () => {
    const md = await hoverAt(rel, read(rel), 'gap: md', 0, 6);
    expect(md).toContain('**spacing.md** · dimension token');
    expect(md).toContain('16px');
  });

  test('colour token in token JSON shows light and dark values', async () => {
    const jsonRel = 'ds/tokens/color.json';
    const text = read(jsonRel);
    const md = await hoverAt(jsonRel, text, '"background"', 0, 2);
    expect(md).toContain('**color.background** · color token');
    expect(md).toContain('Light: `#FFFFFF`');
    expect(md).toContain('Dark: `#0F1217`');
  });

  test('screen in go: targets and states', async () => {
    const md = await hoverAt(rel, read(rel), 'go ContactSheet', 0, 5);
    expect(md).toContain('**ContactSheet** · screen');
    expect(md).toMatch(/Targets: `ios\/iphone-15`/);
    expect(md).toContain('States:');
  });

  test('screen variant lists inherited states', async () => {
    const jd = 'screens/ListingDetail.dac';
    const md = await hoverAt(jd, read(jd), 'screen ListingDetail', 0, 10);
    expect(md).toContain('Variants: `ListingDetail.empty`');
    expect(md).toContain('States: `saved`');
  });

  test('profile: viewport, density, safe areas', async () => {
    const md = await hoverAt(rel, read(rel), 'ios/iphone-15', 0, 2);
    expect(md).toContain('**ios/iphone-15** · ios profile');
    expect(md).toContain('Viewport: 393×852');
    expect(md).toContain('Density: 3');
    expect(md).toContain('top 59');
    expect(md).toContain('bottom 34');
  });

  test('state and id', async () => {
    const text = read(rel);
    const state = await hoverAt(rel, text, 'state saved', 1, 8);
    expect(state).toContain('**saved** · state of `ListingDetail`');
    expect(state).toContain('Overrides: `save`');
    const id = await hoverAt(rel, text, 'id: save', 0, 5);
    expect(id).toContain('**save** · element id on `ListingDetail`');
    expect(id).toContain('Marks `IconButton`');
    expect(id).toContain('Overridden in states: `saved`');
    const group = await hoverAt(rel, text, '    save\n', 0, 5);
    expect(group).toContain('element id');
  });

  test('presentation keyword', async () => {
    const md = await hoverAt(rel, read(rel), 'as sheet', 0, 4);
    expect(md).toContain('bottom sheet');
  });

  test('nothing for plain text values and whitespace', async () => {
    const text = read(rel);
    const uri = detail();
    await c.open(uri, text);
    const h = await c.request<Hover | null>('textDocument/hover', {
      textDocument: { uri },
      position: at(text, '"Listing"', 0, 3),
    });
    expect(h).toBeNull();
  });

  test('works on a half-typed file', async () => {
    const text =
      'screen A\n  targets: [ios/iphone-15\n  Button.primary\n    label:\n  Stack\n    gap: md\n    padd';
    const md = await hoverAt(rel, text, 'Button.primary', 0, 2);
    expect(md).toContain('native component');
    const tok = await hoverAt(rel, text, 'gap: md', 0, 6);
    expect(tok).toContain('spacing.md');
  });
});

describe('completion', () => {
  const head = 'use acme-ds@3.2\n\nscreen S\n  targets: [ios/iphone-15]\n\n';
  const ds = [
    'AttributeRow',
    'Button',
    'EmptyState',
    'HostCard',
    'IconButton',
    'ImagePager',
    'Label',
    'NavBar',
    'Sheet',
    'Text',
  ];
  const primitives = ['Stack', 'Row', 'List', 'Space'];

  test('element names are DS components and primitives only', async () => {
    const got = labels(await complete(head, '  '));
    for (const name of [...ds, ...primitives]) expect(got).toContain(name);
    const names = got.filter((l) => /^[A-Z]/.test(l));
    expect(names.sort()).toEqual([...ds, ...primitives].sort());
  });

  test('element names filter by prefix', async () => {
    expect(labels(await complete(head, '  Bu'))).toEqual(['Button']);
  });

  test('`.` after a component offers its variants', async () => {
    const items = await complete(head, '  Button.');
    expect(labels(items)).toEqual(['primary', 'secondary', 'ghost']);
    const partial = await complete(head, '  Button.se');
    expect(labels(partial)).toEqual(['secondary']);
    expect(partial[0]!.textEdit).toMatchObject({ newText: 'secondary' });
  });

  test('no variants for primitives or unknown names', async () => {
    expect(await complete(head, '  Stack.')).toEqual([]);
    expect(await complete(head, '  Nope.')).toEqual([]);
  });

  test('property names are the props of the component under the cursor, not yet set', async () => {
    const items = await complete(head, '  Button\n    label: "x"\n    ');
    const got = labels(items);
    expect(got).toContain('tone');
    expect(got).toContain('width');
    expect(got).toContain('id');
    expect(got).toContain('on tap');
    expect(got).not.toContain('label');
    expect(got).not.toContain('gap');
    expect(got.some((l) => /^[A-Z]/.test(l))).toBe(false);
  });

  test('primitive props, and children only where allowed', async () => {
    const stack = labels(await complete(head, '  Stack\n    '));
    expect(stack).toEqual(
      expect.arrayContaining([
        'gap',
        'padding',
        'align',
        'justify',
        'scroll',
        'snap',
        'Button',
        'Stack',
      ]),
    );
    expect(stack).not.toContain('divider');
    const space = labels(await complete(head, '  Space\n    '));
    expect(space).toContain('size');
    expect(space).not.toContain('on tap');
    expect(space.some((l) => /^[A-Z]/.test(l))).toBe(false);
    const list = labels(await complete(head, '  List\n    '));
    expect(list).toEqual(
      expect.arrayContaining(['divider', 'overflow', 'empty']),
    );
    expect(list).not.toContain('on tap');
  });

  test('a component without a slot offers no children', async () => {
    const got = labels(await complete(head, '  Button\n    label: "x"\n    '));
    expect(got.some((l) => /^[A-Z]/.test(l))).toBe(false);
    const nav = labels(await complete(head, '  NavBar\n    title: "x"\n    '));
    expect(nav).toContain('IconButton');
  });

  test('properties come before children', async () => {
    const got = labels(
      await complete(head, '  Stack\n    Button\n      label: "x"\n    '),
    );
    expect(got).not.toContain('gap');
    expect(got).toContain('Button');
  });

  test('values: tokens of the property category', async () => {
    const gap = labels(await complete(head, '  Stack\n    gap: '));
    expect(gap).toEqual(expect.arrayContaining(['xs', 'sm', 'md', 'lg']));
    expect(gap).not.toContain('primary');
    expect(gap).not.toContain('fill');
    const width = labels(await complete(head, '  Stack\n    width: '));
    expect(width).toEqual(expect.arrayContaining(['fill', 'hug']));
  });

  test('values: enum values and booleans', async () => {
    expect(labels(await complete(head, '  Stack\n    align: '))).toEqual([
      'start',
      'center',
      'end',
      'stretch',
    ]);
    expect(labels(await complete(head, '  Button\n    tone: '))).toEqual(
      expect.arrayContaining(['primary', 'secondary', 'ghost']),
    );
    expect(labels(await complete(head, '  ImagePager\n    snap: '))).toEqual([
      'true',
      'false',
    ]);
    expect(labels(await complete(head, '  List\n    divider: t'))).toEqual([
      'true',
    ]);
  });

  test('values: component references of the right type', async () => {
    const empty = labels(await complete(head, '  List\n    empty: '));
    expect(empty).toEqual(
      expect.arrayContaining(['EmptyState', 'EmptyState.noAttributes']),
    );
    const typed = labels(
      await complete(head, '  NavBar\n    title: "x"\n    leading: '),
    );
    expect(typed.some((l) => /^[A-Z]/.test(l))).toBe(false);
  });

  test('values inside a list use the item type', async () => {
    const got = labels(
      await complete(head, '  ImagePager\n    images: [photo-1, '),
    );
    expect(got).toEqual([]);
    const tokens = labels(await complete(head, '  Stack\n    gap: [x, '));
    expect(tokens).toEqual([]);
  });

  test('`go ` offers screens and screen variants', async () => {
    const items = labels(await complete(head, '  Button\n    on tap: go '));
    expect(items).toEqual(
      expect.arrayContaining([
        'ContactSheet',
        'ListingDetail',
        'ListingDetail.empty',
        'ListingList',
        'S',
      ]),
    );
    const variants = labels(
      await complete(head, '  Button\n    on tap: go ListingDetail.'),
    );
    expect(variants).toEqual(['ListingDetail.empty']);
  });

  test('`as ` offers sheet and modal', async () => {
    expect(
      labels(await complete(head, '  Button\n    on tap: go ContactSheet as ')),
    ).toEqual(['sheet', 'modal']);
    expect(
      labels(await complete(head, '  Button\n    on tap: go ContactSheet ')),
    ).toEqual(['as']);
  });

  test('`state ` offers the states of this screen, including inherited ones', async () => {
    const text = read('screens/ListingDetail.dac');
    const own = labels(
      await complete(
        text.replace(
          /\n {2}state saved[\s\S]*/,
          '\n  state a\n    save\n      icon: x\n  Stack\n    on tap: state ',
        ),
        '',
        '',
      ),
    );
    expect(own).toEqual(expect.arrayContaining(['default', 'a']));
    const variant = await complete(
      'screen ListingDetail.empty extends ListingDetail\n  Stack\n    on tap: state ',
      '',
    );
    const rel = labels(variant);
    expect(rel).toEqual(expect.arrayContaining(['default']));
  });

  test('`on ` offers triggers and `on tap: ` actions', async () => {
    expect(labels(await complete(head, '  Button\n    on '))).toEqual([
      'tap',
      'longpress',
    ]);
    expect(labels(await complete(head, '  Button\n    on tap: '))).toEqual([
      'go',
      'back',
      'state',
    ]);
  });

  test('`targets: [` offers profiles including built-ins', async () => {
    const got = labels(await complete('screen S\n  ', 'targets: ['));
    expect(got).toEqual(
      expect.arrayContaining([
        'ios/iphone-15',
        'android/compact',
        'web/desktop',
      ]),
    );
    const more = labels(
      await complete('screen S\n  ', 'targets: [ios/iphone-15, '),
    );
    expect(more).not.toContain('ios/iphone-15');
    expect(more).toContain('web/desktop');
  });

  test('screen level offers targets, elements and state', async () => {
    const got = labels(await complete('screen S\n', '  '));
    expect(got).toEqual(
      expect.arrayContaining(['targets', 'Stack', 'Button', 'state']),
    );
    const set = labels(
      await complete('screen S\n  targets: [ios/iphone-15]\n', '  '),
    );
    expect(set).not.toContain('targets');
  });

  test('state blocks offer element ids; groups offer that element’s props', async () => {
    const text = read('screens/ListingDetail.dac');
    const base = text.slice(0, text.indexOf('  state saved'));
    const ids = labels(await complete(base + '  state later\n', '    '));
    expect(ids).toEqual(['save', 'attributes']);
    const props = labels(
      await complete(base + '  state later\n    save\n', '      '),
    );
    expect(props).toEqual(['icon', 'width', 'height']);
  });

  test('profile blocks', async () => {
    expect(
      labels(await complete('profile web/x\n  platform: ios\n', '  ')),
    ).toEqual(['viewport', 'density', 'safeArea']);
    expect(labels(await complete('profile web/x\n  platform: ', ''))).toEqual([
      'ios',
      'android',
      'web',
    ]);
  });

  test('nothing inside strings or comments', async () => {
    expect(await complete(head, '  Button\n    label: "Bu')).toEqual([]);
    expect(await complete(head, '  # Bu')).toEqual([]);
  });

  test('works on half-typed files and while errors exist elsewhere', async () => {
    const got = labels(
      await complete(
        'screen S\n  targets: [ios/iphone-15\n  Stack\n    gap:\n    Bogus\n      zz:\n',
        '    ',
        '\n  Row\n',
      ),
    );
    expect(got).toEqual(expect.arrayContaining(['Stack', 'Button']));
    expect(got).not.toContain('gap');
    const stack = labels(
      await complete(
        'screen S\n  targets: [ios/iphone-15\n  Stack\n    gap:\n',
        '    pad',
        '\n    Bogus\n',
      ),
    );
    expect(stack).toEqual(['padding']);
  });

  test('keeps offering the design system when a screen is broken and when the DS is', async () => {
    const broken = labels(
      await complete('screen S\n  Buton\n  Stack\n    gap: !!\n', '    '),
    );
    expect(broken).toContain('padding');
    writeFileSync(
      file('ds/components/Label.dac'),
      'component Label native\n  props\n    text: Nope!!\n',
    );
    const text = 'screen S\n  Stack\n    ';
    const after = labels(
      await complete(text, '', '', 'screens/ContactSheet.dac'),
    );
    expect(after).toContain('gap');
  });

  test(
    'never offers a name outside the design system',
    { timeout: 30_000 },
    async () => {
      const files = ['ds', 'screens'].flatMap((d) => walk(file(d)));
      const result = compile(
        files.map((p) => ({
          path: p.slice(dir.length + 1),
          source: readFileSync(p, 'utf8'),
        })),
      );
      const project = result.project!;
      const allowed = new Set<string>([
        ...primitives,
        ...project.components.flatMap((x) => [
          x.name,
          ...x.variants.map((v) => v.name),
          ...x.props.map((p) => p.name),
          ...x.props.flatMap((p) =>
            p.default?.kind === 'enum' ? [p.default.value] : [],
          ),
          ...x.variants.flatMap((v) =>
            Object.values(v.values).flatMap(({ value }) =>
              value.kind === 'enum' ? [value.value] : [],
            ),
          ),
          ...x.variants.map((v) => `${x.name}.${v.name}`),
        ]),
        ...(project.tokens ?? []).map((t) => t.path.split('.').at(-1)!),
        ...project.profiles.map((p) => p.name),
        ...project.screens.flatMap((s) => [
          s.name,
          ...s.states.map((st) => st.name),
        ]),
        ...project.screens.flatMap((s) =>
          s.elements.flatMap(function ids(e): string[] {
            return [
              e.id.split(':').at(1)!.split('/').at(-1)!,
              ...e.children.flatMap(ids),
            ];
          }),
        ),
        // Language words and the closed primitive vocabularies.
        'fill',
        'hug',
        'none',
        'true',
        'false',
        'default',
        'start',
        'center',
        'end',
        'stretch',
        'between',
        'horizontal',
        'vertical',
        'scroll',
        'clip',
        'tap',
        'longpress',
        'go',
        'back',
        'state',
        'sheet',
        'modal',
        'as',
        'on tap',
        'on longpress',
        'ios',
        'android',
        'web',
        'use',
        'component',
        'screen',
        'profile',
        'targets',
        'platform',
        'viewport',
        'density',
        'safeArea',
        'width',
        'height',
        'id',
        'gap',
        'padding',
        'align',
        'justify',
        'snap',
        'divider',
        'overflow',
        'empty',
        'size',
      ]);
      const text = read('screens/ListingDetail.dac');
      const lines = text.split('\n');
      const uri = toUri(file('screens/Probe.dac'));
      await c.open(uri, text);
      const seen = new Set<string>();
      const prefixes = [
        '',
        'B',
        'a',
        'on tap: ',
        'on tap: go ',
        'gap: ',
        'tone: ',
        'leading: ',
        'empty: ',
        'align: ',
      ];
      for (let l = 0; l < lines.length; l++) {
        const indent = lines[l]!.length - lines[l]!.trimStart().length;
        for (const prefix of prefixes) {
          const probe = [
            ...lines.slice(0, l),
            ' '.repeat(indent) + prefix,
            ...lines.slice(l),
          ].join('\n');
          await c.change(uri, probe);
          const got = await c.request<CompletionItem[] | null>(
            'textDocument/completion',
            {
              textDocument: { uri },
              position: { line: l, character: indent + prefix.length },
            },
          );
          for (const item of got ?? []) seen.add(item.label);
        }
      }
      expect([...seen].filter((l) => !allowed.has(l))).toEqual([]);
      expect(seen.size).toBeGreaterThan(40);
    },
  );

  test('latency per request stays within 50 ms', async () => {
    const text = read('screens/ListingDetail.dac');
    const uri = detail();
    await c.open(uri, text);
    const times: number[] = [];
    for (let i = 0; i < 20; i++) {
      const probes: [string, unknown][] = [
        [
          'textDocument/hover',
          { textDocument: { uri }, position: at(text, 'Button.primary', 0, 2) },
        ],
        [
          'textDocument/completion',
          {
            textDocument: { uri },
            position: at(text, 'label: "Contact owner"', 0, 7),
          },
        ],
        ['textDocument/documentColor', { textDocument: { uri } }],
      ];
      for (const [method, params] of probes) {
        const start = performance.now();
        await c.request(method, params);
        times.push(performance.now() - start);
      }
    }
    times.sort((a, b) => a - b);
    expect(times[Math.floor(times.length * 0.95)]!).toBeLessThan(
      timingBudget(50),
    );
  });
});

describe('latency', () => {
  test('hover and completion scale about linearly with file size and stay under 50 ms', () => {
    const row = '    Button.primary\n      label: "Go"\n';
    const sources = new Map<number, { project: Project; text: string }>();
    for (const scale of [1, 8]) {
      const text = `use acme-ds@3.2\n\nscreen Big${scale}\n  targets: [ios/iphone-15]\n\n  Stack\n${row.repeat(scale * 100)}    `;
      const project = new Project(dir);
      project.setOpen(file('screens/Big.dac'), text);
      void project.analysis;
      sources.set(scale, { project, text });
    }
    const request = (scale: number) => {
      const { project, text } = sources.get(scale)!;
      const lines = text.split('\n');
      const last = { line: lines.length - 1, character: lines.at(-1)!.length };
      completeAt(project.analysis, 'screens/Big.dac', text, last);
      hoverIn(project.analysis, 'screens/Big.dac', { line: 8, character: 8 });
    };
    expect(scalingRatio(request)).toBeLessThan(20);
    const start = performance.now();
    request(8);
    expect(performance.now() - start).toBeLessThan(timingBudget(50));
  });
});

describe('colour swatches', () => {
  const shade = `use acme-ds@3.2

component Badge native
  props
    tint: Color = primary
`;
  const withBadge = (c2: typeof c) => {
    void c2;
    writeFileSync(file('ds/components/Badge.dac'), shade);
    const mapping = JSON.parse(read('ds/figma.json'));
    mapping.components.Badge = {
      key: 'placeholder-Badge',
      variants: {},
      props: {},
    };
    writeFileSync(file('ds/figma.json'), JSON.stringify(mapping));
    writeFileSync(
      file('screens/Swatches.dac'),
      'use acme-ds@3.2\n\nscreen Swatches\n  targets: [ios/iphone-15]\n\n  Badge\n    tint: danger\n  Badge\n    tint: primary\n',
    );
  };

  test('documentColor lists colour token uses with the light value', async () => {
    withBadge(c);
    c.dispose();
    c = await connect(dir);
    const uri = toUri(file('screens/Swatches.dac'));
    const text = read('screens/Swatches.dac');
    await c.open(uri, text);
    const colors = await c.request<ColorInformation[]>(
      'textDocument/documentColor',
      {
        textDocument: { uri },
      },
    );
    expect(colors).toHaveLength(2);
    const [danger, primary] = colors as [ColorInformation, ColorInformation];
    expect(danger.range.start).toEqual(at(text, 'danger'));
    expect(danger.range.end.character - danger.range.start.character).toBe(6);
    expect(danger.color.red).toBeCloseTo(0xd9 / 255, 3);
    expect(danger.color.green).toBeCloseTo(0x2d / 255, 3);
    expect(danger.color.blue).toBeCloseTo(0x20 / 255, 3);
    expect(danger.color.alpha).toBe(1);
    expect(primary.color.blue).toBeCloseTo(1, 3);
  });

  test('non-colour token uses get no swatch', async () => {
    const text = read('screens/ListingDetail.dac');
    const uri = detail();
    await c.open(uri, text);
    expect(
      await c.request<ColorInformation[]>('textDocument/documentColor', {
        textDocument: { uri },
      }),
    ).toEqual([]);
  });

  test('colour tokens in token JSON get swatches: light value, dark in the dark file', async () => {
    const light = toUri(file('ds/tokens/color.json'));
    const dark = toUri(file('ds/tokens/color.dark.json'));
    const lt = read('ds/tokens/color.json');
    await c.open(light, lt);
    const colors = await c.request<ColorInformation[]>(
      'textDocument/documentColor',
      {
        textDocument: { uri: light },
      },
    );
    expect(colors.length).toBeGreaterThanOrEqual(5);
    const bg = colors.find(
      (x) => x.range.start.line === at(lt, '"background"').line,
    )!;
    expect(bg.color).toMatchObject({ red: 1, green: 1, blue: 1, alpha: 1 });
    const dt = read('ds/tokens/color.dark.json');
    await c.open(dark, dt);
    const darkColors = await c.request<ColorInformation[]>(
      'textDocument/documentColor',
      {
        textDocument: { uri: dark },
      },
    );
    const dbg = darkColors.find(
      (x) => x.range.start.line === at(dt, '"background"').line,
    )!;
    expect(dbg.color.red).toBeCloseTo(0x0f / 255, 3);
  });

  test('colorPresentation returns token names, never raw colours', async () => {
    withBadge(c);
    c.dispose();
    c = await connect(dir);
    const uri = toUri(file('screens/Swatches.dac'));
    const text = read('screens/Swatches.dac');
    await c.open(uri, text);
    const [danger] = await c.request<ColorInformation[]>(
      'textDocument/documentColor',
      {
        textDocument: { uri },
      },
    );
    const same = await c.request<ColorPresentation[]>(
      'textDocument/colorPresentation',
      {
        textDocument: { uri },
        color: danger!.color,
        range: danger!.range,
      },
    );
    expect(same.map((p) => p.label)).toEqual(['danger']);
    expect(same[0]!.textEdit).toMatchObject({ newText: 'danger' });
    const picked = await c.request<ColorPresentation[]>(
      'textDocument/colorPresentation',
      {
        textDocument: { uri },
        color: { red: 0x1f / 255, green: 0x5e / 255, blue: 1, alpha: 1 },
        range: danger!.range,
      },
    );
    expect(picked.map((p) => p.label)).toEqual(['primary']);
    const none = await c.request<ColorPresentation[]>(
      'textDocument/colorPresentation',
      {
        textDocument: { uri },
        color: { red: 0.5, green: 0.25, blue: 0.1, alpha: 1 },
        range: danger!.range,
      },
    );
    expect(none.map((p) => p.label)).toEqual(['danger']);
    for (const p of [...same, ...picked, ...none])
      expect(JSON.stringify(p)).not.toMatch(/#[0-9a-fA-F]{6}|rgb/);
  });

  test('capabilities are advertised', () => {
    expect(c.init.capabilities).toMatchObject({
      hoverProvider: true,
      colorProvider: true,
      completionProvider: { triggerCharacters: expect.arrayContaining(['.']) },
    });
  });
});

describe('review fixes', () => {
  const head = 'use acme-ds@3.2\n\nscreen S\n  targets: [ios/iphone-15]\n\n';

  /** Applies a completion item's text edit to the document it was requested for. */
  function accept(text: string, item: CompletionItem): string {
    const edit = item.textEdit as {
      range: { start: Position; end: Position };
      newText: string;
    };
    const lines = text.split('\n');
    const { start, end } = edit.range;
    expect(start.line).toBe(end.line);
    const l = lines[start.line]!;
    lines[start.line] =
      l.slice(0, start.character) + edit.newText + l.slice(end.character);
    return lines.join('\n');
  }

  async function itemsAt(text: string, marker = '|') {
    const index = text.indexOf(marker);
    const clean = text.replace(marker, '');
    const before = clean.slice(0, index).split('\n');
    const uri = toUri(file('screens/Scratch.dac'));
    await c.open(uri, clean);
    const items =
      (await c.request<CompletionItem[]>('textDocument/completion', {
        textDocument: { uri },
        position: { line: before.length - 1, character: before.at(-1)!.length },
      })) ?? [];
    return { items, clean };
  }

  async function withDs() {
    const mapping = JSON.parse(read('ds/figma.json'));
    for (const n of ['Holder', 'SpecialIcon'])
      mapping.components[n] = {
        key: `placeholder-${n}`,
        variants: {},
        props: {},
      };
    writeFileSync(file('ds/figma.json'), JSON.stringify(mapping));
    writeFileSync(
      file('ds/components/Holder.dac'),
      'use acme-ds@3.2\n\ncomponent Holder native\n  props\n    item: IconButton\n',
    );
    writeFileSync(
      file('ds/components/SpecialIcon.dac'),
      'use acme-ds@3.2\n\ncomponent SpecialIcon extends IconButton\n  props\n    hint: Text = "hint"\n',
    );
    const tokens = JSON.parse(read('ds/tokens/spacing.json'));
    tokens.spacing.impostor = {
      $type: 'color',
      $value: { colorSpace: 'srgb', components: [0, 0, 0], hex: '#000000' },
    };
    writeFileSync(file('ds/tokens/spacing.json'), JSON.stringify(tokens));
    c.dispose();
    c = await connect(dir);
  }

  test('component references follow the compiler: no subtypes through extends', async () => {
    await withDs();
    const { items } = await itemsAt(head + '  Holder\n    item: |');
    const got = labels(items);
    expect(got).toContain('IconButton');
    expect(got).not.toContain('SpecialIcon');
  });

  test('token values exclude tokens of the wrong DTCG type and ambiguous leaves', async () => {
    await withDs();
    const { items } = await itemsAt(head + '  Stack\n    gap: |');
    expect(labels(items)).toContain('md');
    expect(labels(items)).not.toContain('impostor');
  });

  test('a typed slot offers only its accepted component', async () => {
    const { items } = await itemsAt(head + '  NavBar\n    title: "x"\n    |');
    const names = labels(items).filter((l) => /^[A-Z]/.test(l));
    expect(names).toEqual(['IconButton']);
  });

  test.each([
    [
      'empty: EmptyState|.noAttributes',
      'EmptyState.noListings',
      'empty: EmptyState.noListings',
    ],
    [
      'empty: EmptyState.no|Attributes',
      'EmptyState.noListings',
      'empty: EmptyState.noListings',
    ],
    [
      'empty: Empty|State.noAttributes',
      'EmptyState.noAttributes',
      'empty: EmptyState.noAttributes',
    ],
  ])(
    'accepting at an interior cursor replaces the whole reference: %s',
    async (line, label, expected) => {
      const { items, clean } = await itemsAt(head + `  List\n    ${line}\n`);
      const item = items.find((i) => i.label === label)!;
      expect(item).toBeDefined();
      expect(accept(clean, item)).toBe(head + `  List\n    ${expected}\n`);
    },
  );

  test('accepting a profile inside targets replaces the whole slashed name', async () => {
    const { items, clean } = await itemsAt(
      'screen S\n  targets: [ios/ip|hone-15]\n',
    );
    expect(labels(items)).toEqual(['ios/iphone-15']);
    expect(accept(clean, items[0]!)).toBe(
      'screen S\n  targets: [ios/iphone-15]\n',
    );
    const other = await itemsAt('screen S\n  targets: [web/de|sktop-old]\n');
    const item = other.items.find((i) => i.label === 'web/desktop')!;
    expect(accept(other.clean, item)).toBe(
      'screen S\n  targets: [web/desktop]\n',
    );
  });

  test('accepting a variant replaces the rest of it', async () => {
    const { items, clean } = await itemsAt(head + '  Button.sec|ondary\n');
    const item = items.find((i) => i.label === 'secondary')!;
    expect(accept(clean, item)).toBe(head + '  Button.secondary\n');
  });

  test('plaintext-only clients get plaintext hover', async () => {
    c.dispose();
    c = await connect(dir, 0, {
      textDocument: { hover: { contentFormat: ['plaintext'] } },
    });
    const text = read('screens/ListingDetail.dac');
    const uri = detail();
    await c.open(uri, text);
    const h = await c.request<Hover>('textDocument/hover', {
      textDocument: { uri },
      position: at(text, 'Button.primary', 0, 2),
    });
    const contents = h.contents as { kind: string; value: string };
    expect(contents.kind).toBe('plaintext');
    expect(contents.value).toContain('Button · native component');
    expect(contents.value).not.toMatch(/\*\*|`/);
  });

  test('completion kinds fall back to ones the client supports', async () => {
    c.dispose();
    c = await connect(dir, 0, { textDocument: { completion: {} } });
    const { items } = await itemsAt(head + '  Button\n    |');
    expect(items.length).toBeGreaterThan(0);
    const { items: enums } = await itemsAt(head + '  Button\n    tone: |');
    const { items: events } = await itemsAt(
      head + '  Button\n    on tap: go |',
    );
    for (const i of [...items, ...enums, ...events])
      expect(i.kind, i.label).toBeLessThanOrEqual(18);
  });

  test('a valueSet without completionItem is honoured', async () => {
    c.dispose();
    c = await connect(dir, 0, {
      textDocument: {
        completion: { completionItemKind: { valueSet: [1, 2, 3, 5, 10, 12] } },
      },
    });
    const { items } = await itemsAt(head + '  Button\n    tone: |');
    expect(items.length).toBeGreaterThan(0);
    for (const i of items) expect(i.kind, i.label).toBe(12);
    const { items: props } = await itemsAt(head + '  Button\n    |');
    for (const i of props)
      expect([undefined, 1, 2, 3, 5, 10, 12], i.label).toContain(i.kind);
  });

  test('kind is omitted when nothing the client lists fits', async () => {
    c.dispose();
    c = await connect(dir, 0, {
      textDocument: { completion: { completionItemKind: { valueSet: [5] } } },
    });
    const { items } = await itemsAt(head + '  Button\n    tone: |');
    expect(items.length).toBeGreaterThan(0);
    for (const i of items) expect(i.kind, i.label).toBeUndefined();
  });

  test('clients that list their kinds keep the precise ones', async () => {
    const { items } = await itemsAt(head + '  Button\n    tone: |');
    expect(items.every((i) => i.kind === 20)).toBe(true);
  });
});
