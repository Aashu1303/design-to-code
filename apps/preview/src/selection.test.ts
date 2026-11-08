import { expect, test } from 'vitest';

import { readSelection, writeSelection } from './selection.js';

test('before and after revisions round-trip through the URL hash', () => {
  const selection = readSelection(
    '#screen=ListingDetail&before=ROOT&after=abc123&mode=dark',
  );
  expect(selection.before).toBe('ROOT');
  expect(selection.after).toBe('abc123');
  expect(readSelection(writeSelection(selection))).toMatchObject(selection);
});
