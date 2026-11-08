import { expect, test } from 'vitest';

import { presentationOf } from './project.js';
import { listingProject } from './test-project.js';

test('a screen only ever opened as a sheet is presented as a sheet', () => {
  expect(presentationOf(listingProject, 'ContactSheet')).toBe('sheet');
});

test('pushed or never-opened screens are full screens', () => {
  expect(presentationOf(listingProject, 'ListingDetail')).toBeUndefined();
  expect(presentationOf(listingProject, 'ListingList')).toBeUndefined();
});
