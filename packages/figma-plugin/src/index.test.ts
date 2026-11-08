import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

import { Bundle, buildBundle, listScreens, parseBundle } from './index.js';

const sample: unknown = JSON.parse(
  readFileSync(
    new URL('../fixtures/listing.bundle.json', import.meta.url),
    'utf8',
  ),
);
const bundle = Bundle.parse(sample);
const mapping = bundle.figmaMapping!;

test('sample is a checked bundle built from the listing IR', () => {
  const original: unknown = JSON.parse(
    readFileSync(
      new URL(
        '../../../fixtures/listing/ir/ListingDetail.ir.json',
        import.meta.url,
      ),
      'utf8',
    ),
  );
  expect(bundle.ir).toEqual(original);
  expect(buildBundle(bundle.ir, mapping)).toEqual(bundle);
});

test('lists every screen with its targets and selected profile details', () => {
  const selected = bundle.profiles[0]!;
  const screens = listScreens(buildBundle(bundle.ir, mapping, [selected]));
  expect(screens.map((screen) => screen.name)).toEqual(
    bundle.ir.screens.map((screen) => screen.name),
  );
  for (const [i, screen] of screens.entries()) {
    expect(screen.targets).toEqual(bundle.ir.screens[i]!.targets);
    expect(screen.profiles).toEqual(
      bundle.ir.profiles.filter(
        (profile) =>
          profile.name === selected && screen.targets.includes(selected),
      ),
    );
  }
});

test('derives component keys from the checked DS mapping and preserves property metadata', () => {
  const generated = buildBundle(bundle.ir, mapping);
  expect(generated.figmaKeys).toEqual(
    Object.fromEntries(
      Object.entries(mapping.components).map(([name, entry]) => [
        name,
        entry.key,
      ]),
    ),
  );
  expect(generated.figmaMapping).toEqual(mapping);
  expect(
    Object.values(generated.figmaKeys).every((key) =>
      key.startsWith('placeholder-'),
    ),
  ).toBe(true);
  const changed = structuredClone(mapping);
  changed.components.Button!.key = 'published-button';
  expect(buildBundle(bundle.ir, changed).figmaKeys.Button).toBe(
    'published-button',
  );
  delete changed.components.Button;
  expect(() => buildBundle(bundle.ir, changed)).toThrow(
    'Missing Figma mapping',
  );
});

test('rejects invalid versions, extra fields, profile selections and key maps', () => {
  for (const change of [
    { bundleVersion: '2' },
    { extra: true },
    { profiles: [] },
    { profiles: ['missing/profile'] },
    { profiles: [bundle.profiles[0], bundle.profiles[0]] },
    { figmaKeys: { MissingComponent: 'key' } },
    { figmaKeys: { [bundle.ir.components[0]!.name]: ' ' } },
  ])
    expect(Bundle.safeParse({ ...bundle, ...change }).success).toBe(false);
});

test('reports malformed JSON, structural errors and IR reference errors readably', () => {
  expect(parseBundle('{')).toEqual({
    success: false,
    errors: [expect.stringContaining('Invalid JSON')],
  });
  expect(parseBundle('{}')).toEqual({
    success: false,
    errors: expect.arrayContaining([expect.stringContaining('bundleVersion:')]),
  });
  const invalid = structuredClone(bundle);
  invalid.ir.screens[0]!.targets = ['missing/profile'];
  const result = parseBundle(JSON.stringify(invalid));
  expect(result.success).toBe(false);
  if (!result.success) expect(result.errors.join('\n')).toContain('ir.screens');
});

test('an imported partial mapping remains valid so missing native entries can fall back', () => {
  const partial = structuredClone(bundle);
  delete partial.figmaMapping!.components.Button;
  delete partial.figmaKeys.Button;
  expect(Bundle.safeParse(partial).success).toBe(true);
});
