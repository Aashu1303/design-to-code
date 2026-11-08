import { expect, test } from 'vitest';
import { closestName } from './index.js';

test.each([
  ['xq', ['md']],
  ['Foo', ['Tab', 'Row']],
  ['x', ['y']],
  ['go', ['to']],
])('no suggestion for short unrelated name %s', (input, candidates) => {
  expect(closestName(input, candidates)).toBeUndefined();
});

test('suggests near misses and case-only differences', () => {
  expect(closestName('AppButon', ['AppButton', 'AppText'])).toBe('AppButton');
  expect(closestName('Bils', ['Bills', 'Balances'])).toBe('Bills');
  expect(closestName('md', ['MD', 'lg'])).toBe('MD');
});
