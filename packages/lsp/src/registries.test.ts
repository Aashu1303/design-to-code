import { expect, test } from 'vitest';
import { analyze } from './analysis.js';
import { complete } from './complete.js';
import { hover } from './hover.js';

const sources = [
  {
    path: 'ds/Button.dac',
    text: 'use ds@1.0\ncomponent Button native\n  props\n    status: Status = enabled\n    icon: Icon = add\n',
  },
  { path: 'ds/enums.json', text: '{"Status":["enabled","loading"]}' },
  { path: 'ds/assets.json', text: '{"icons":["add","back"],"images":[]}' },
];
for (const [prop, values] of [
  ['status', ['enabled', 'loading']],
  ['icon', ['add', 'back']],
] as const) {
  test(`declared ${prop} completion and hover, including unused names`, () => {
    const prefix = `use ds@1.0\nscreen Home\n  targets: [android/compact]\n  Button\n    ${prop}: `;
    const analysis = analyze(
      '/tmp',
      [...sources, { path: 'screens/Home.dac', text: prefix }],
      new Map(),
    );
    const pos = { line: 4, character: prefix.split('\n').at(-1)!.length };
    expect(
      complete(analysis, 'screens/Home.dac', prefix, pos).map((i) => i.label),
    ).toEqual([...values]);
    const full = analyze(
      '/tmp',
      [
        ...sources,
        { path: 'screens/Home.dac', text: prefix + values[1] + '\n' },
      ],
      new Map(),
    );
    const result = hover(full, 'screens/Home.dac', {
      ...pos,
      character: pos.character + 1,
    });
    expect(JSON.stringify(result)).toContain(values[1]);
  });
}
