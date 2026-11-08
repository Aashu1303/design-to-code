import { describe, expect, it } from 'vitest';
import { compile } from './index.js';

const profile = {
  path: 'p.dac',
  source: 'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n',
};
const tokens = {
  path: 'tokens/base.json',
  source: JSON.stringify({
    spacing: {
      $type: 'dimension',
      scale: { md: { $value: { value: 16, unit: 'px' } } },
    },
    radius: { $type: 'dimension', md: { $value: { value: 4, unit: 'px' } } },
    size: { $type: 'dimension', large: { $value: { value: 40, unit: 'px' } } },
    color: {
      $type: 'color',
      md: { $value: { colorSpace: 'srgb', components: [0, 0, 0] } },
    },
  }),
};
const input = (body: string) => [
  profile,
  tokens,
  { path: 'x.dac', source: `use ds@1.0\n${body}` },
];

describe('category-aware token lowering', () => {
  it('separates equal leaves by category and indexes only token uses', () => {
    const result = compile(
      input(
        'component Box native\n  props\n    color: Color\n    radius: Radius\nscreen Home\n  targets: [ios/p]\n  Stack\n    padding: md\n    width: fill\n    height: large\n    align: center\n    scroll: vertical\n    Box\n      color: md\n      radius: md\n',
      ),
    );
    expect(result.diagnostics).toEqual([]);
    expect(
      result.symbols
        .filter((s) => s.kind === 'token' && !s.declaration)
        .map((s) => s.name),
    ).toEqual(['spacing.scale.md', 'size.large', 'color.md', 'radius.md']);
    expect(
      result.project?.screens[0]?.elements[0]?.props.padding?.value,
    ).toEqual({ kind: 'token', category: 'spacing', name: 'scale.md' });
  });

  it('resolves defaults, variants, template props, and state/screen overrides', () => {
    const result = compile(
      input(
        'component Box native\n  props\n    gap: Spacing = md\n  variant roomy\n    gap: md\ncomponent Wrapper\n  props\n    gap: Spacing = md\n  Stack\n    gap: gap\nscreen Home\n  targets: [ios/p]\n  Box.roomy\n    id: box\n  state saved\n    box\n      gap: md\nscreen Home.empty extends Home\n  box\n    gap: md\n',
      ),
    );
    expect(result.diagnostics).toEqual([]);
    const uses = result.symbols.filter(
      (s) => s.kind === 'token' && !s.declaration,
    );
    expect(uses).toHaveLength(5);
    expect(uses.every((s) => s.name === 'spacing.scale.md')).toBe(true);
  });

  it('lets a component prop win over a token with the same leaf', () => {
    const result = compile(
      input(
        'component Wrapper\n  props\n    md: Spacing = none\n  Stack\n    gap: md\n',
      ),
    );
    expect(result.project?.components[0]?.root?.props.gap?.value).toEqual({
      kind: 'prop',
      name: 'md',
    });
    expect(
      result.symbols.filter((s) => s.kind === 'token' && !s.declaration),
    ).toEqual([]);
  });

  it('rejects ambiguous leaves and incompatible token types', () => {
    const ambiguous = {
      ...tokens,
      source: JSON.stringify({
        spacing: {
          $type: 'dimension',
          a: { md: { $value: { value: 1, unit: 'px' } } },
          b: { md: { $value: { value: 2, unit: 'px' } } },
        },
      }),
    };
    const result = compile([
      profile,
      ambiguous,
      {
        path: 'x.dac',
        source:
          'use ds@1.0\nscreen Home\n  targets: [ios/p]\n  Stack\n    gap: md\n',
      },
    ]);
    expect(result.diagnostics[0]?.code).toBe('DAC008');
    expect(result.diagnostics[0]?.message).toContain('ambiguous');
    const mismatch = compile([
      profile,
      { ...tokens, source: '{"spacing":{"$type":"number","md":{"$value":1}}}' },
      {
        path: 'x.dac',
        source:
          'use ds@1.0\nscreen Home\n  targets: [ios/p]\n  Stack\n    gap: md\n',
      },
    ]);
    expect(mismatch.diagnostics[0]?.code).toBe('DAC008');
  });

  it.each(['width', 'height', 'padding', 'gap'])(
    'rejects raw %s literals at their value range',
    (property) => {
      const result = compile(
        input(
          `screen Home\n  targets: [ios/p]\n  Stack\n    ${property}: 16\n`,
        ),
      );
      expect(result.diagnostics[0]?.code).toBe('DAC007');
      expect(
        result.diagnostics[0]!.range.end.offset -
          result.diagnostics[0]!.range.start.offset,
      ).toBe(2);
    },
  );
});
