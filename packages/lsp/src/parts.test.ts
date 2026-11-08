import { expect, test } from 'vitest';
import { analyze } from './analysis.js';
import { complete } from './complete.js';
import { hover } from './hover.js';

const ds = {
  path: 'ds/Tabs.dac',
  text: 'use ds@1.0\ncomponent Tabs native\n  parts\n    pantry\n    bills\n',
};
test.each(['tap', 'longpress'])(
  'parts complete after on %s and support action completion',
  (trigger) => {
    const prefix = `use ds@1.0\nscreen Home\n  targets: [android/compact]\n  Tabs\n    on ${trigger} `;
    const analysis = analyze(
      '/tmp',
      [ds, { path: 'screens/Home.dac', text: prefix }],
      new Map(),
    );
    const pos = { line: 4, character: prefix.split('\n').at(-1)!.length };
    expect(
      complete(analysis, 'screens/Home.dac', prefix, pos).map((i) => i.label),
    ).toEqual(['pantry', 'bills']);
    const action = prefix + 'pantry: ';
    expect(
      complete(analysis, 'screens/Home.dac', action, {
        ...pos,
        character: action.split('\n').at(-1)!.length,
      }).map((i) => i.label),
    ).toEqual(['go', 'back', 'state']);
  },
);
test('component hover lists parts', () => {
  const text =
    'use ds@1.0\nscreen Home\n  targets: [android/compact]\n  Tabs\n';
  const analysis = analyze(
    '/tmp',
    [ds, { path: 'screens/Home.dac', text }],
    new Map(),
  );
  expect(
    JSON.stringify(
      hover(analysis, 'screens/Home.dac', { line: 3, character: 3 }),
    ),
  ).toContain('Parts:');
  expect(
    JSON.stringify(
      hover(analysis, 'screens/Home.dac', { line: 3, character: 3 }),
    ),
  ).toContain('pantry');
});
