import { expect, test } from 'vitest';

import { placeholder } from './index.js';

test('figma-plugin placeholder', () => {
  expect(placeholder).toBe('figma-plugin');
});
