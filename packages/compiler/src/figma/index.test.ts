import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compile } from '../lower/index.js';
import { FigmaMapping } from './index.js';

const component = {
  path: 'ds/components/Button.dac',
  source:
    'use ds@1.0\ncomponent Button native\n  props\n    label: Text = "OK"\n    enabled: Bool = true\n  variant primary\n    label: "Send"\n',
};
const entry = {
  key: 'placeholder-button',
  variants: { primary: { properties: { Tone: 'Primary' } } },
  props: {
    label: { name: 'Label#1:0', kind: 'text' },
    enabled: { name: 'Enabled#1:1', kind: 'boolean' },
  },
};
const mapping = { version: '1', components: { Button: entry } };
const file = (value: unknown) => ({
  path: 'ds/figma.json',
  source: JSON.stringify(value, null, 2),
});

test('loads a checked mapping with the project, independently of file order', () => {
  const files = [component, file(mapping)];
  const result = compile(files);
  expect(result.diagnostics).toEqual([]);
  expect(result.project?.components[0]?.native).toBe(true);
  expect(result.figmaMapping).toEqual(mapping);
  const reference = result.symbols.find(
    (symbol) => symbol.file === 'ds/figma.json',
  );
  expect(reference).toMatchObject({
    kind: 'component',
    name: 'Button',
    declaration: false,
  });
  expect(
    files[1]!.source.slice(
      reference!.range.start.offset,
      reference!.range.end.offset,
    ),
  ).toBe('Button');
  expect(compile([...files].reverse())).toEqual(result);
  expect(compile([component]).diagnostics).toEqual([]);
});

test.each(['text', 'boolean', 'instance swap', 'variant'])(
  'supports %s component properties',
  (kind) => {
    expect(
      FigmaMapping.safeParse({
        ...mapping,
        components: {
          Button: { ...entry, props: { label: { name: 'Label', kind } } },
        },
      }).success,
    ).toBe(true);
  },
);

test.each([
  ['malformed', '{'],
  ['schema', JSON.stringify({ ...mapping, version: '2' })],
  [
    'unknown component',
    JSON.stringify({ ...mapping, components: { Missing: entry } }),
  ],
  [
    'unknown variant',
    JSON.stringify({
      ...mapping,
      components: {
        Button: { ...entry, variants: { missing: { properties: {} } } },
      },
    }),
  ],
  [
    'unknown prop',
    JSON.stringify({
      ...mapping,
      components: {
        Button: {
          ...entry,
          props: { missing: { name: 'Missing', kind: 'text' } },
        },
      },
    }),
  ],
  ['missing native', JSON.stringify({ version: '1', components: {} })],
])('reports %s as ranged DAC052 without throwing', (_name, source) => {
  const result = compile([component, { path: 'ds/figma.json', source }]);
  expect(result.project).toBeUndefined();
  expect(result.diagnostics.length).toBeGreaterThan(0);
  for (const diagnostic of result.diagnostics) {
    expect(diagnostic.code).toBe('DAC052');
    expect(diagnostic.range.start.line).toBeGreaterThan(0);
    expect(diagnostic.frame).toContain('^');
  }
});

test('ranges refer to the exact nested key, including BOM and UTF-16 offsets', () => {
  const source =
    '\uFEFF' +
    JSON.stringify(
      {
        ...mapping,
        components: {
          Button: {
            ...entry,
            props: { missing: { name: 'é😀', kind: 'text' } },
          },
        },
      },
      null,
      2,
    );
  const diagnostic = compile([component, { path: 'ds/figma.json', source }])
    .diagnostics[0]!;
  expect(
    source.slice(diagnostic.range.start.offset, diagnostic.range.end.offset),
  ).toBe('missing');
});

test('validates inherited native props and variants and requires derived keys', () => {
  const derived = {
    path: 'ds/Derived.dac',
    source:
      'use ds@1.0\ncomponent Derived extends Button\n  props\n    label: Text = "Derived"\n',
  };
  expect(
    compile([component, derived, file(mapping)]).diagnostics.map(
      (d) => d.message,
    ),
  ).toContain('Native component Derived is missing from the Figma mapping.');
  expect(
    compile([
      component,
      derived,
      file({ ...mapping, components: { Button: entry, Derived: entry } }),
    ]).diagnostics,
  ).toEqual([]);
});

test('rejects multiple mapping files', () => {
  const result = compile([
    component,
    file(mapping),
    { ...file(mapping), path: 'other/figma.json' },
  ]);
  expect(result.diagnostics.map((d) => d.code)).toEqual(['DAC052', 'DAC052']);
});

test('covers the catalog fixture', () => {
  const source = readFileSync(
    new URL('../../../../fixtures/errors/DAC052-figma.json', import.meta.url),
    'utf8',
  );
  const result = compile([component, { path: 'ds/figma.json', source }]);
  expect(result.diagnostics.map((d) => d.code)).toEqual(['DAC052']);
  expect(result.diagnostics[0]).toMatchObject({
    line: 6,
    column: 10,
    message: 'Unknown mapped prop Button.typo.',
  });
});

test('slot mapping requires a declared slot; omission is a silent fallback', () => {
  const mapped = file({
    ...mapping,
    components: { Button: { ...entry, slot: 'Content' } },
  });
  expect(compile([component, mapped]).diagnostics).toMatchObject([
    { code: 'DAC052', message: 'Mapped slot on Button requires a slot prop.' },
  ]);
  const slotted = {
    ...component,
    source: component.source.replace(
      '    label:',
      '    children: Slot\n    label:',
    ),
  };
  expect(compile([slotted, mapped]).diagnostics).toEqual([]);
  expect(compile([slotted, file(mapping)]).diagnostics).toEqual([]);
  expect(
    FigmaMapping.safeParse({
      ...mapping,
      components: { Button: { ...entry, slot: ' ' } },
    }).success,
  ).toBe(false);
});

test('covers the invalid slot DAC052 fixture', () => {
  const source = readFileSync(
    new URL('../../../../fixtures/errors/DAC052-slot.json', import.meta.url),
    'utf8',
  );
  expect(
    compile([component, { path: 'ds/figma.json', source }]).diagnostics,
  ).toMatchObject([
    { code: 'DAC052', message: 'Mapped slot on Button requires a slot prop.' },
  ]);
});

test.each([
  { kind: 'text', values: { ok: 'OK' } },
  { kind: 'boolean', values: { true: 'True' } },
  { kind: 'variant', values: { '': 'Option' } },
  { kind: 'instance swap', values: { add: '' } },
  { kind: 'text', path: ' ' },
  { kind: 'text', path: '' },
])('rejects invalid additive mapping fields as DAC052: %j', (prop) => {
  const result = compile([
    component,
    file({
      ...mapping,
      components: {
        Button: { ...entry, props: { label: { name: 'Label', ...prop } } },
      },
    }),
  ]);
  expect(result.diagnostics.length).toBeGreaterThan(0);
  expect(result.diagnostics.every((d) => d.code === 'DAC052')).toBe(true);
});

test('accepts nested paths on all kinds and value maps on swap and variant props', () => {
  for (const kind of ['text', 'boolean', 'instance swap', 'variant']) {
    expect(
      FigmaMapping.safeParse({
        ...mapping,
        components: {
          Button: {
            ...entry,
            props: {
              label: {
                name: 'Label',
                kind,
                path: 'Confirm button',
                ...(['variant', 'instance swap'].includes(kind)
                  ? { values: { add: 'published-key' } }
                  : {}),
              },
            },
          },
        },
      }).success,
    ).toBe(true);
  }
});

test('invalid Bool value-map key fixture produces DAC052 at the key', () => {
  const source = readFileSync(
    new URL('./fixtures/invalid-values.json', import.meta.url),
    'utf8',
  );
  const result = compile([component, { path: 'ds/figma.json', source }]);
  expect(result.diagnostics).toMatchObject([
    {
      code: 'DAC052',
      message: 'Invalid value-map key tru for Button.enabled.',
    },
  ]);
  const at = result.diagnostics[0]!.range;
  expect(source.slice(at.start.offset, at.end.offset)).toBe('tru');
});

test.each([
  ['tone', 'primary', true],
  ['tone', 'primry', false],
  ['icon', 'add', true],
  ['icon', 'typo', false],
  ['enabled', 'false', true],
  ['enabled', 'False', false],
  ['label', 'arbitrary', true],
])('checks value-map key %s.%s against the DS', (prop, key, valid) => {
  const ds = {
    ...component,
    source: component.source.replace(
      '    enabled:',
      '    tone: Tone = primary\n    icon: Icon = add\n    enabled:',
    ),
  };
  const result = compile([
    ds,
    file({
      ...mapping,
      components: {
        Button: {
          ...entry,
          props: {
            [prop]: {
              name: 'Value',
              kind: prop === 'icon' ? 'instance swap' : 'variant',
              values: { [key]: 'Mapped' },
            },
          },
        },
      },
    }),
  ]);
  expect(result.diagnostics.map((d) => d.code)).toEqual(
    valid ? [] : ['DAC052'],
  );
});

test('part mappings use exact nonempty paths and reject undeclared part keys', () => {
  const native = {
    ...component,
    source: component.source + '  parts\n    confirm\n',
  };
  const value = {
    version: '1',
    components: {
      Button: {
        ...entry,
        parts: { confirm: { path: ['actions', 'Confirm button'] } },
      },
    },
  };
  const result = compile([native, file(value)]);
  expect(result.diagnostics).toEqual([]);
  expect(result.figmaMapping?.components.Button?.parts?.confirm?.path).toEqual([
    'actions',
    'Confirm button',
  ]);
  expect(
    compile([
      native,
      file({
        ...value,
        components: {
          Button: { ...entry, parts: { typo: { path: ['Confirm button'] } } },
        },
      }),
    ]).diagnostics.map((d) => d.code),
  ).toContain('DAC052');
  expect(
    FigmaMapping.safeParse({
      ...value,
      components: { Button: { ...entry, parts: { confirm: { path: [] } } } },
    }).success,
  ).toBe(false);
  expect(compile([native, file(mapping)]).diagnostics).toEqual([]);
});
