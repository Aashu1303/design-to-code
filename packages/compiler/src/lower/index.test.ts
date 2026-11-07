import { describe, expect, it } from 'vitest';
import { compile } from './index.js';

describe('compile', () => {
  it('lowers a project and records declarations and references', () => {
    const result = compile([
      {
        path: 'profile.dac',
        source:
          'profile ios/phone\n  platform: ios\n  viewport: 320x640\n  density: 2\n',
      },
      {
        path: 'home.dac',
        source:
          'use acme-ds@3.2\nscreen Home\n  targets: [ios/phone]\n  Stack\n',
      },
    ]);
    expect(result.diagnostics).toEqual([]);
    expect(result.project?.screens[0]?.elements[0]?.id).toBe('Home:Stack[1]');
    expect(
      result.symbols.map(({ kind, name, declaration }) => [
        kind,
        name,
        declaration,
      ]),
    ).toEqual([
      ['profile', 'ios/phone', true],
      ['screen', 'Home', true],
      ['profile', 'ios/phone', false],
    ]);
  });

  it('includes parser diagnostics and never throws', () => {
    const result = compile([
      { path: 'bad.dac', source: 'screen Home\n  targets: [\n' },
    ]);
    expect(result.project).toBeUndefined();
    expect(result.diagnostics.length).toBeGreaterThan(0);
  });
});
