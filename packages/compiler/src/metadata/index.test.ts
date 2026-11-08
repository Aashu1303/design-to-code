import { describe, expect, test } from 'vitest';

import { compile } from '../index.js';
import { PRIMITIVES, UNIVERSAL_PROPS } from '../ir/schema.js';
import {
  componentRefAccepts,
  enumValues,
  primitiveAcceptsChildren,
  primitiveAcceptsInteractions,
  primitiveNames,
  universalProps,
  primitiveProps,
  slotAccepts,
  tokenIndex,
} from './index.js';

const token = (path: string, type: string) =>
  ({ path, type, values: { light: 0, dark: 0 } }) as never;

describe('design-system metadata', () => {
  test('primitives', () => {
    expect([...primitiveNames]).toEqual(['Stack', 'Row', 'List', 'Space']);
    expect(primitiveProps.Space).toEqual({ size: { type: 'Spacing' } });
    expect(primitiveProps.Stack!.width).toEqual({
      type: 'Sizing',
      default: 'hug',
    });
  });

  test('agrees with the IR schema constants and the compiler rules', () => {
    expect(Object.keys(primitiveProps)).toEqual([...PRIMITIVES]);
    expect(Object.keys(universalProps)).toEqual([...UNIVERSAL_PROPS]);
    expect(PRIMITIVES.filter((n) => !primitiveAcceptsChildren(n))).toEqual([
      'Space',
    ]);
    expect(PRIMITIVES.filter((n) => !primitiveAcceptsInteractions(n))).toEqual([
      'List',
      'Space',
    ]);
  });

  test('token index follows category, DTCG type and unambiguous leaf', () => {
    const index = tokenIndex([
      token('spacing.md', 'dimension'),
      token('spacing.impostor', 'color'),
      token('spacing.a.dup', 'dimension'),
      token('spacing.b.dup', 'dimension'),
      token('radius.md', 'dimension'),
    ]);
    expect(index.leaves('Spacing').sort()).toEqual(['md']);
    expect(index.matches('Spacing', 'dup')).toHaveLength(2);
    expect(index.matches('Spacing', 'impostor')).toEqual([]);
    expect(index.leaves('Radius')).toEqual(['md']);
    expect(index.leaves('Nope')).toEqual([]);
  });

  test('component references and slots', () => {
    expect(componentRefAccepts('IconButton', 'IconButton')).toBe(true);
    expect(componentRefAccepts('IconButton', 'SpecialIcon')).toBe(false);
    expect(slotAccepts('IconButton', 'Button')).toBe(false);
    expect(slotAccepts(null, 'Button')).toBe(true);
  });

  test('enum values include built-ins and DS usage', () => {
    expect(enumValues('Align', [])).toContain('stretch');
    const { project } = compile([
      {
        path: 'ds/c.dac',
        source:
          'use acme-ds@1.0\n\ncomponent Chip native\n  props\n    tone: Tone = calm\n  variant loud\n    tone: loud\n',
      },
    ]);
    expect(enumValues('Tone', project?.components ?? []).sort()).toEqual([
      'calm',
      'loud',
    ]);
  });
});
