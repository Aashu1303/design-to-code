import { expect, test } from 'vitest';
import { compile } from '@dac/compiler';
import { getComponent, listComponents } from './describe.js';

test('DS descriptions expose declared native parts', () => {
  const result = compile([
    {
      path: 'ds/Tabs.dac',
      source:
        'use ds@1.0\ncomponent Tabs native\n  parts\n    pantry\n    bills\n',
    },
  ]);
  expect(result.diagnostics).toEqual([]);
  expect(listComponents(result.project!)[0]?.parts).toEqual([
    'pantry',
    'bills',
  ]);
  expect(getComponent(result.project!, undefined, 'Tabs')?.parts).toEqual([
    'pantry',
    'bills',
  ]);
});
