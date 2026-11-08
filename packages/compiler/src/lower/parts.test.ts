import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compile } from './index.js';
import { format } from '../format/index.js';
import { diffProjects, formatDiffText } from '../diff/index.js';
import { ir } from '../index.js';

const ds = {
  path: 'ds/tabs.dac',
  source: 'use ds@1.0\ncomponent Tabs native\n  parts\n    first\n    second\n',
};
const source = `use ds@1.0
screen Home
  targets: [android/compact]
  Tabs
    id: tabs
    on tap first: back
    on tap second: go Home
  state changed
    tabs
      on tap first: go Home
`;
const project = (text = source) => {
  const result = compile([ds, { path: 'screens/Home.dac', source: text }]);
  expect(result.diagnostics).toEqual([]);
  return result.project!;
};
test.each(['DAC057', 'DAC058', 'DAC059', 'DAC060', 'DAC061', 'DAC062'])(
  '%s failing fixture',
  (code) => {
    const files = JSON.parse(
      readFileSync(
        new URL(
          `../../../../fixtures/errors/${code}-parts.json`,
          import.meta.url,
        ),
        'utf8',
      ),
    );
    expect(compile(files).diagnostics.map((d) => d.code)).toContain(code);
  },
);
test('parts round-trip and state overrides replace only the matching part', () => {
  const p = project();
  expect(p.version).toBe('0.3');
  expect(p.components[0]!.parts).toEqual(['first', 'second']);
  const actions = ir.applyState(p.screens[0]!, 'changed')[0]!.interactions;
  expect(actions).toHaveLength(2);
  expect(actions.find((i) => i.part === 'first')?.action.kind).toBe('go');
  expect(format(format(ds.source).text).text).toBe(format(ds.source).text);
  expect(project(format(source).text)).toBeDefined();
});
test('state validates the merged action set and duplicate override pairs', () => {
  for (const [text, code] of [
    [source.replace('on tap first: go Home', 'on tap: back'), 'DAC061'],
    [
      source.replace(
        'on tap first: go Home',
        'on tap first: back\n      on tap first: back',
      ),
      'DAC060',
    ],
    [source.replace('on tap first: go Home', 'on tap unknown: back'), 'DAC057'],
  ])
    expect(
      compile([
        ds,
        { path: 'screens/Home.dac', source: text! },
      ]).diagnostics.map((d) => d.code),
    ).toContain(code);
});
test('native extensions inherit parts unchanged', () => {
  const result = compile([
    {
      ...ds,
      source:
        ds.source +
        'component Derived extends Tabs\n  props\n    text: Text = "x"\n',
    },
  ]);
  expect(result.diagnostics).toEqual([]);
  expect(
    result.project!.components.find((c) => c.name === 'Derived')?.parts,
  ).toEqual(['first', 'second']);
});
test('diff identity includes part and ignores action declaration order', () => {
  const p = project();
  const swapped = project(
    source.replace(
      '    on tap first: back\n    on tap second: go Home',
      '    on tap second: go Home\n    on tap first: back',
    ),
  );
  expect(
    diffProjects(p, swapped).filter((c) => c.kind === 'navigation-changed'),
  ).toEqual([]);
  const changed = project(
    source.replace('on tap second: go Home', 'on tap second: back'),
  );
  expect(
    diffProjects(p, changed).filter((c) => c.kind === 'navigation-changed'),
  ).toMatchObject([{ path: 'Tabs[tabs].on tap second' }]);
  expect(formatDiffText(diffProjects(p, changed))).toContain(
    'tap second: go Home as push → tap second: back',
  );
});

test('IR rejects invalid part metadata and interactions independently of source compilation', () => {
  const p = project();
  for (const change of [
    (x: typeof p) => {
      x.screens[0]!.elements[0]!.interactions[0]!.part = 'unknown';
    },
    (x: typeof p) => {
      x.components[0]!.parts = ['first', 'first'];
    },
    (x: typeof p) => {
      x.screens[0]!.elements[0]!.interactions.push({
        ...x.screens[0]!.elements[0]!.interactions[0]!,
        part: undefined,
      });
    },
  ]) {
    const invalid = structuredClone(p);
    change(invalid);
    expect(ir.Project.safeParse(invalid).success).toBe(false);
  }
  expect(ir.Project.safeParse({ ...p, version: '0.2' }).success).toBe(false);
});

test('screen variant overrides replace by trigger and part', () => {
  const result = compile([
    ds,
    {
      path: 'screens/Home.dac',
      source:
        source +
        'screen Home.other extends Home\n  tabs\n    on tap second: back\n',
    },
  ]);
  expect(result.diagnostics).toEqual([]);
  const actions = result.project!.screens.find((s) => s.name === 'Home.other')!
    .elements[0]!.interactions;
  expect(actions).toHaveLength(2);
  expect(actions.find((i) => i.part === 'first')?.action.kind).toBe('back');
  expect(actions.find((i) => i.part === 'second')?.action.kind).toBe('back');
});
