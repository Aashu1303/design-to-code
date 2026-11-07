import { expect, test } from 'vitest';

import { bundled } from './sources.js';
import { themeFromTokens } from './tokens.js';

const listing = bundled.find((s) => s.name.includes('fixtures/listing/'))!;

test('the listing DS tokens become CSS variables', () => {
  const theme = themeFromTokens(listing.tokens);
  expect(theme).toMatchObject({
    '--dac-spacing-md': '16px',
    '--dac-radius-full': '9999px',
    '--dac-color-primary': '#1F5EFF',
    '--dac-color-onPrimary': '#FFFFFF',
    '--dac-type-title': '700 22px/1.25 Inter',
    '--dac-type-caption-letter-spacing': '0.2px',
  });
});

test('changing a token file changes the theme', () => {
  const edited = structuredClone(listing.tokens) as {
    spacing?: Record<string, { $value: { value: number; unit: string } }>;
  }[];
  const spacing = edited.find((f) => f.spacing)!.spacing!;
  spacing.md!.$value.value = 20;
  spacing.huge = { $value: { value: 64, unit: 'px' } };
  const theme = themeFromTokens(edited);
  expect(theme['--dac-spacing-md']).toBe('20px');
  expect(theme['--dac-spacing-huge']).toBe('64px');
  expect(themeFromTokens(listing.tokens)['--dac-spacing-md']).toBe('16px');
});

test('DTCG details: inherited $type, aliases, alpha, string values', () => {
  expect(
    themeFromTokens([
      {
        color: {
          $type: 'color',
          brand: { $value: '{color.base}' },
          base: { $value: '#000' },
          veil: {
            $value: {
              colorSpace: 'srgb',
              components: [0, 0, 0],
              alpha: 0.5,
              hex: '#000000',
            },
          },
        },
        spacing: { tight: { $type: 'dimension', $value: '2px' } },
        $description: 'ignored',
      },
    ]),
  ).toEqual({
    '--dac-color-brand': 'var(--dac-color-base)',
    '--dac-color-base': '#000',
    '--dac-color-veil': 'color(srgb 0 0 0 / 0.5)',
    '--dac-spacing-tight': '2px',
  });
});
