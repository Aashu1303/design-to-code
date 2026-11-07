import { expect, test } from 'vitest';

import { primitiveStyle } from './layout.js';
import { el } from './test-ir.js';

test('Stack is a column, Row is a row, with token gap and padding', () => {
  expect(
    primitiveStyle(
      el('Stack', { gap: { token: 'md' }, padding: { token: 'lg' } }),
      'column',
    ),
  ).toMatchObject({
    display: 'flex',
    flexDirection: 'column',
    gap: 'var(--dac-spacing-md)',
    padding: 'var(--dac-spacing-lg)',
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
  });
  expect(primitiveStyle(el('Row'), 'column').flexDirection).toBe('row');
  expect(primitiveStyle(el('List'), 'column').flexDirection).toBe('column');
});

test('align and justify map to flex alignment', () => {
  const s = primitiveStyle(
    el('Row', { align: 'center', justify: 'between' }),
    'column',
  );
  expect(s.alignItems).toBe('center');
  expect(s.justifyContent).toBe('space-between');
  expect(
    primitiveStyle(el('Stack', { align: 'stretch', justify: 'end' }), 'column'),
  ).toMatchObject({ alignItems: 'stretch', justifyContent: 'flex-end' });
});

test('width: fill grows on the main axis and stretches across it', () => {
  expect(primitiveStyle(el('Stack', { width: 'fill' }), 'row')).toMatchObject({
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
  });
  expect(
    primitiveStyle(el('Stack', { width: 'fill' }), 'column').alignSelf,
  ).toBe('stretch');
  expect(
    primitiveStyle(el('Stack', { height: 'fill' }), 'column').flexGrow,
  ).toBe(1);
  expect(
    primitiveStyle(el('Stack', { width: 'hug' }), 'row'),
  ).not.toHaveProperty('flexGrow');
  expect(
    primitiveStyle(el('Stack', { width: { token: 'card' } }), 'row').width,
  ).toBe('var(--dac-size-card)');
});

test('scroll and snap', () => {
  expect(
    primitiveStyle(el('Row', { scroll: 'horizontal', snap: true }), 'column'),
  ).toMatchObject({
    overflowX: 'auto',
    overflowY: 'hidden',
    scrollSnapType: 'x mandatory',
  });
  expect(
    primitiveStyle(el('Stack', { scroll: 'vertical' }), 'column'),
  ).toMatchObject({
    overflowY: 'auto',
  });
  expect(
    primitiveStyle(el('Stack', { snap: true }), 'column'),
  ).not.toHaveProperty('scrollSnapType');
});

test('List overflow: scroll scrolls, clip clips', () => {
  expect(
    primitiveStyle(el('List', { overflow: 'scroll' }), 'column').overflowY,
  ).toBe('auto');
  expect(
    primitiveStyle(el('List', { overflow: 'clip' }), 'column').overflow,
  ).toBe('hidden');
});

test('Space takes its size along the parent axis', () => {
  const space = el('Space', { size: { token: 'md' } });
  expect(primitiveStyle(space, 'column')).toEqual({
    flex: 'none',
    height: 'var(--dac-spacing-md)',
  });
  expect(primitiveStyle(space, 'row')).toEqual({
    flex: 'none',
    width: 'var(--dac-spacing-md)',
  });
});

test('hug (default or explicit) keeps the intrinsic size, so stretch cannot widen it', () => {
  for (const props of [{}, { width: 'hug', height: 'hug' }]) {
    for (const parent of ['column', 'row'] as const) {
      const s = primitiveStyle(el('Row', props), parent);
      expect(s).toMatchObject({ width: 'fit-content', height: 'fit-content' });
      expect(s).not.toHaveProperty('alignSelf');
      expect(s).not.toHaveProperty('flexGrow');
    }
  }
  const fill = primitiveStyle(el('Row', { width: 'fill' }), 'column');
  expect(fill.alignSelf).toBe('stretch');
  expect(fill).not.toHaveProperty('width');
  expect(fill.height).toBe('fit-content');
});
