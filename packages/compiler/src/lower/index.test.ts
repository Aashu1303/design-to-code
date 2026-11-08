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

  it('resolves component, screen and profile names across files', () => {
    const result = compile([
      {
        path: 'screen.dac',
        source:
          'use ds@1.0\nscreen Home\n  targets: [ios/missing]\n  Missing\n    on tap: go Checkout\n',
      },
    ]);
    expect(result.project).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toEqual([
      'DAC014',
      'DAC004',
      'DAC010',
    ]);
  });

  it('resolves component variants and dotted screen navigation', () => {
    const valid = compile([
      {
        path: 'p.dac',
        source:
          'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
      },
      {
        path: 'c.dac',
        source:
          'use ds@1.0\ncomponent Button native\n  props\n    tone: Tone = primary\n  variant primary\n    tone: primary\n',
      },
      {
        path: 's.dac',
        source:
          'use ds@1.0\nscreen Home\n  targets: [ios/p]\n  Button.primary\n    on tap: go Detail.empty\nscreen Detail\n  targets: [ios/p]\nscreen Detail.empty extends Detail\n  Stack\n',
      },
    ]);
    expect(valid.diagnostics.map((d) => d.code)).not.toContain('DAC010');
    const invalid = compile([
      {
        path: 'x.dac',
        source:
          'use ds@1.0\nscreen Home\n  Stack\n    on tap: go Detail.empty\n',
      },
    ]);
    expect(invalid.diagnostics.map((d) => d.code)).toContain('DAC010');
  });
});
