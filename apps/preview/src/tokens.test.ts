import type { ir } from '@dac/compiler';
import { expect, test } from 'vitest';

import { listingProject } from './test-project.js';
import { cssVar, themeFromTokens } from './tokens.js';

test('the IR token table becomes CSS variables', () => {
  expect(themeFromTokens(listingProject.tokens)).toMatchObject({
    '--dac-spacing-md': '16px',
    '--dac-radius-full': '9999px',
    '--dac-color-primary': '#1F5EFF',
    '--dac-color-onPrimary': '#FFFFFF',
    '--dac-type-title': '700 22px/1.25 Inter',
    '--dac-type-caption-letter-spacing': '0.2px',
  });
});

test('dark mode takes the dark values', () => {
  const light = themeFromTokens(listingProject.tokens, 'light');
  const dark = themeFromTokens(listingProject.tokens, 'dark');
  expect(Object.keys(dark)).toEqual(Object.keys(light));
  expect(dark['--dac-color-background']).not.toBe(
    light['--dac-color-background'],
  );
  expect(dark['--dac-spacing-md']).toBe('16px');
});

test('editing a token value changes the theme', () => {
  const edited = listingProject.tokens!.map((t) =>
    t.path === 'spacing.md'
      ? {
          ...t,
          values: { ...t.values, light: { value: 20, unit: 'px' as const } },
        }
      : t,
  );
  expect(themeFromTokens(edited)['--dac-spacing-md']).toBe('20px');
  expect(themeFromTokens(listingProject.tokens)['--dac-spacing-md']).toBe(
    '16px',
  );
});

test('value details: alpha colours, nested paths, weights, families', () => {
  const same = <T>(v: T) => ({ light: v, dark: v });
  const tokens: NonNullable<ir.Project['tokens']> = [
    {
      path: 'color.veil',
      type: 'color',
      values: same({
        colorSpace: 'srgb' as const,
        components: [0, 0, 0] as [number, number, number],
        alpha: 0.5,
        hex: '#000000',
      }),
    },
    {
      path: 'spacing.scale.md',
      type: 'dimension',
      values: same({ value: 1, unit: 'rem' as const }),
    },
    { path: 'type.weight', type: 'fontWeight', values: same('semi-bold') },
    {
      path: 'type.family',
      type: 'fontFamily',
      values: same(['Foo Bar', 'serif']),
    },
    { path: 'size.ratio', type: 'number', values: same(1.5) },
  ];
  expect(themeFromTokens(tokens)).toEqual({
    '--dac-color-veil': 'color(srgb 0 0 0 / 0.5)',
    '--dac-spacing-scale-md': '1rem',
    '--dac-type-weight': '600',
    '--dac-type-family': '"Foo Bar", serif',
    '--dac-size-ratio': '1.5',
  });
  expect(cssVar('spacing', 'scale.md')).toBe('var(--dac-spacing-scale-md)');
});
