import { expect, test } from 'vitest';

import { placeholder } from './index.js';

test('cli placeholder', () => {
  expect(placeholder).toBe('cli');
});
