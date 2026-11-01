import { expect, test } from 'vitest';

import { placeholder } from './index.js';

test('preview placeholder', () => {
  expect(placeholder).toBe('preview');
});
