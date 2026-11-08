import { expect, test } from 'vitest';
import { quickFixes } from './actions.js';

test('structured spelling suggestion edits only its exact name range', () => {
  const range = {
    start: { line: 0, character: 2 },
    end: { line: 0, character: 10 },
  };
  const diagnostic = {
    range,
    code: 'DAC004',
    message: 'Unknown component',
    data: {
      hint: 'Did you mean `AppButton`?',
      suggestion: { range, replacement: 'AppButton' },
    },
  };
  expect(
    quickFixes('file:///screen.dac', [diagnostic], ['  AppButon.primary']),
  ).toEqual([
    {
      title: 'Replace with `AppButton`',
      kind: 'quickfix',
      diagnostics: [diagnostic],
      edit: {
        changes: { 'file:///screen.dac': [{ range, newText: 'AppButton' }] },
      },
    },
  ]);
});
