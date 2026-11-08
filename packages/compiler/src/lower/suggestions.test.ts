import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compile } from './index.js';
import { closestName } from '../metadata/index.js';

const ds = {
  path: 'ds/components.dac',
  source: `use ds@1.0
component AppButton native
  props
    label: Text
    padding: Spacing
    status: Status = enabled
    icon: Icon = add
  variant primary
    label: "OK"
  parts
    confirm
`,
};
const screen = `use ds@1.0
screen Home
  targets: [android/compact]
  AppButton.primary
    id: button
    label: "OK"
  state approved
    button
      label: "Done"
`;
const files = [
  ds,
  { path: 'ds/enums.json', source: '{"Status":["enabled","loading"]}' },
  { path: 'ds/assets.json', source: '{"icons":["add","back"],"images":[]}' },
  {
    path: 'ds/tokens/base.json',
    source:
      '{"spacing":{"$type":"dimension","medium":{"$value":{"value":16,"unit":"px"}}}}',
  },
];

test.each([
  ['AppButton.primary', 'AppButon.primary', 'DAC004', 'AppButton'],
  ['AppButton.primary', 'AppButton.primray', 'DAC009', 'primary'],
  ['label: "OK"', 'lable: "OK"', 'DAC005', 'label'],
  ['label: "OK"', 'on tap: go Hmoe', 'DAC010', 'Home'],
  ['label: "OK"', 'on tap: state apporved', 'DAC041', 'approved'],
  ['label: "OK"', 'status: enabeld', 'DAC053', 'enabled'],
  ['label: "OK"', 'icon: ad', 'DAC055', 'add'],
  ['label: "OK"', 'on tap confrim: back', 'DAC057', 'confirm'],
  ['label: "OK"', 'padding: meduim', 'DAC008', 'medium'],
  ['label: "OK"', 'width: fil', 'DAC008', 'fill'],
  ['label: "OK"', 'height: hu', 'DAC008', 'hug'],
])('%s → %s suggests %s', (from, to, code, replacement) => {
  const source = screen.replace(from, to);
  const result = compile([...files, { path: 'screens/Home.dac', source }]);
  expect(result.diagnostics, JSON.stringify(result.diagnostics)).toHaveLength(
    1,
  );
  const d = result.diagnostics[0]!;
  expect(d.code).toBe(code);
  expect(d.hint).toBe(`Did you mean \`${replacement}\`?`);
  expect(d.suggestion?.replacement).toBe(replacement);
  const range = d.suggestion!.range;
  expect(source.slice(range.start.offset, range.end.offset)).not.toContain(' ');
  const fixed =
    source.slice(0, range.start.offset) +
    replacement +
    source.slice(range.end.offset);
  expect(
    compile([...files, { path: 'screens/Home.dac', source: fixed }])
      .diagnostics,
  ).toEqual([]);
});

test('ties, distant names, case and transposition', () => {
  expect(closestName('cat', ['bat', 'hat'])).toBeUndefined();
  expect(closestName('unknown', ['AppButton'])).toBeUndefined();
  expect(closestName('appbutton', ['AppButton'])).toBe('AppButton');
  expect(closestName('ab', ['ba'])).toBe('ba');
  expect(closestName('ca', ['abc'])).toBeUndefined();
  expect(closestName('Balnaces', ['Balances'])).toBe('Balances');
  expect(closestName('cat', ['CAT', 'Cat'])).toBeUndefined();
  expect(closestName('cat', ['bat', 'hat', 'cat'])).toBe('cat');
});

test('Rasoi typo emits only the component diagnostic', () => {
  const root = new URL('../../../../examples/rasoi/', import.meta.url);
  const inputs = ['ds', 'screens'].flatMap((folder) =>
    readdirSync(new URL(folder, root), { recursive: true, encoding: 'utf8' })
      .filter((n) => /\.(dac|json)$/.test(n))
      .map((n) => ({
        path: `${folder}/${n}`,
        source: readFileSync(new URL(`${folder}/${n}`, root), 'utf8'),
      })),
  );
  const file = inputs.find(
    (f) => f.path.startsWith('screens/') && f.source.includes('AppButton.'),
  )!;
  file.source = file.source.replace('AppButton.', 'AppButon.');
  const result = compile(inputs);
  expect(result.diagnostics.map((d) => [d.code, d.hint])).toEqual([
    ['DAC004', 'Did you mean `AppButton`?'],
  ]);
});

test('override property and screen variant suggestions stay in scope', () => {
  const source = screen.replace('label: "Done"', 'lable: "Done"');
  expect(
    compile([...files, { path: 'screens/Home.dac', source }]).diagnostics[0]
      ?.suggestion?.replacement,
  ).toBe('label');
  const variant = {
    path: 'screens/variant.dac',
    source:
      'use ds@1.0\nscreen Home.empty extends Home\n  AppButton\n    on tap: go Home.emtpy\n',
  };
  const d = compile([
    ...files,
    { path: 'screens/Home.dac', source: screen },
    variant,
  ]).diagnostics[0]!;
  expect(d.suggestion?.replacement).toBe('Home.empty');
  expect(
    variant.source.slice(
      d.suggestion!.range.start.offset,
      d.suggestion!.range.end.offset,
    ),
  ).toBe('Home.emtpy');
});

test('part spelling range distinguishes event and part with the same spelling', () => {
  const source = screen.replace('label: "OK"', 'on tap tap: back');
  const modifiedDs = {
    ...ds,
    source: ds.source.replace('    confirm', '    taps'),
  };
  const d = compile([
    ...files.filter((f) => f !== ds),
    modifiedDs,
    { path: 'screens/Home.dac', source },
  ]).diagnostics[0]!;
  expect(d.suggestion?.replacement).toBe('taps');
  expect(d.suggestion?.range.start.offset).toBe(source.indexOf('tap:'));
});

test.each([
  ['leading: Foo', 'DAC004'],
  ['leading: AppButton.primray', 'DAC009'],
  ['leading: [Foo, AppButton.primray]', 'DAC004', 'DAC009'],
])('unknown elements still check references in %s', (property, ...codes) => {
  const source = screen
    .replace('AppButton.primary', 'Missing')
    .replace('label: "OK"', property);
  const result = compile([...files, { path: 'screens/Home.dac', source }]);
  expect(result.diagnostics.map((d) => d.code)).toEqual(['DAC004', ...codes]);
});

test.each([
  ['near', 'AppButton'],
  ['tie', undefined],
])('DAC004 %s fixture preserves suggestion data', (kind, replacement) => {
  const source = readFileSync(
    new URL(
      `../../../../fixtures/errors/DAC004-${kind}-lower.dac`,
      import.meta.url,
    ),
    'utf8',
  );
  const result = compile([
    { path: 'fixture.dac', source },
    {
      path: 'profile.dac',
      source: 'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
    },
  ]);
  expect(result.diagnostics).toHaveLength(1);
  const d = result.diagnostics[0]!;
  expect(d.code).toBe('DAC004');
  if (replacement) {
    expect(d.hint).toBe('Did you mean `AppButton`?');
    expect(d.suggestion).toEqual({ replacement, range: d.range });
    expect(source.slice(d.range.start.offset, d.range.end.offset)).toBe(
      'AppButon',
    );
  } else {
    expect(d.hint).toBe('Use a declared component or declare this component.');
    expect(d.suggestion).toBeUndefined();
  }
});
