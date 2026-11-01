import { expect, test } from 'vitest';

import { placeholder } from './index.js';

test('vscode placeholder', () => {
  expect(placeholder).toBe('vscode');
});
