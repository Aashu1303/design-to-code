import { expect, test } from 'vitest';

import { placeholder } from './index.js';

test('compiler placeholder', () => {
  expect(placeholder).toBe('compiler');
});
