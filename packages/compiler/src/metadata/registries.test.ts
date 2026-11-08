import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compile } from '../lower/index.js';
import { loadRegistries } from './registries.js';

const ds = (value = 'enabled', type = 'Status') => ({
  path: 'ds/Button.dac',
  source: `use ds@1.0\ncomponent Button native\n  props\n    status: ${type} = ${value}\n    icon: Icon = add\n`,
});
const enums = {
  path: 'ds/enums.json',
  source: '{"Status":["enabled","loading"]}',
};
const assets = {
  path: 'ds/assets.json',
  source: '{"icons":["add","back"],"images":[]}',
};

test.each(['DAC053', 'DAC054', 'DAC055', 'DAC056'])(
  '%s failing fixture',
  (code) => {
    const files = JSON.parse(
      readFileSync(
        new URL(
          `../../../../fixtures/errors/${code}-registry.json`,
          import.meta.url,
        ),
        'utf8',
      ),
    );
    expect(compile(files).diagnostics.map((d) => d.code)).toContain(code);
  },
);
test('optional registries enforce defaults, lists, variants and state values', () => {
  expect(compile([ds('typo')]).project).toBeDefined();
  expect(compile([ds(), enums, assets]).diagnostics).toEqual([]);
  const source = `use ds@1.0\ncomponent Button native\n  props\n    icons: Icon[] = [add, missing]\n    status: Status = enabled\n  variant bad\n    status: typo\n`;
  expect(
    compile([{ path: 'ds/Button.dac', source }, enums, assets]).diagnostics.map(
      (d) => d.code,
    ),
  ).toEqual(['DAC053', 'DAC055']);
});
test('malformed, duplicate and BOM registries', () => {
  expect(
    loadRegistries([{ ...enums, source: '\uFEFF' + enums.source }]).diagnostics,
  ).toEqual([]);
  expect(
    loadRegistries([enums, { ...enums, path: 'other/ds/enums.json' }])
      .diagnostics,
  ).toHaveLength(2);
  expect(
    loadRegistries([
      { ...assets, source: '{"icons":["add","add"],"images":[]}' },
    ]).diagnostics[0]?.code,
  ).toBe('DAC056');
});
test('mapping uses declared values even when unused and rejects undeclared keys', () => {
  const mapping = (key: string) => ({
    path: 'ds/figma.json',
    source: JSON.stringify({
      version: '1',
      components: {
        Button: {
          key: 'button',
          variants: {},
          props: {
            status: {
              name: 'State',
              kind: 'variant',
              values: { [key]: 'Loading' },
            },
            icon: {
              name: 'Icon',
              kind: 'instance swap',
              values: { back: 'back-key' },
            },
          },
        },
      },
    }),
  });
  expect(
    compile([ds(), enums, assets, mapping('loading')]).diagnostics,
  ).toEqual([]);
  expect(
    compile([ds(), enums, assets, mapping('typo')]).diagnostics.map(
      (d) => d.code,
    ),
  ).toEqual(['DAC052']);
});

test.each([
  '    status: typo\n',
  '    id: action\n  state changed\n    action\n      status: typo\n',
])('bad enum values in screen props and state overrides', (body) => {
  const result = compile([
    ds(),
    enums,
    {
      path: 'screens/Home.dac',
      source: `use ds@1.0\nscreen Home\n  targets: [android/compact]\n  Button\n${body}`,
    },
  ]);
  expect(result.diagnostics.map((d) => d.code)).toContain('DAC053');
});
