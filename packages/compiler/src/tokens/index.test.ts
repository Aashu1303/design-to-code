import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadTokens } from './index.js';

const file = (data: unknown, name = 'base.json') => ({
  path: `ds/tokens/${name}`,
  source: JSON.stringify(data, null, 2),
});
const dimension = (value: number) => ({ value, unit: 'px' });

describe('DTCG tokens', () => {
  it('inherits group types, resolves chains and composite aliases, and keeps canonical names', () => {
    const result = loadTokens([
      file({
        spacing: {
          $type: 'dimension',
          base: { $value: dimension(8) },
          nested: { md: { $value: '{spacing.base}' } },
        },
        number: { $type: 'number', line: { $value: 1.5 } },
        typography: {
          body: {
            $type: 'typography',
            $value: {
              fontFamily: 'Inter',
              fontSize: '{spacing.nested.md}',
              fontWeight: 400,
              letterSpacing: dimension(0),
              lineHeight: '{number.line}',
            },
          },
        },
        alias: { $value: '{spacing.nested.md}' },
      }),
    ]);
    expect(result.diagnostics).toEqual([]);
    expect(result.tokens.find((t) => t.path === 'alias')).toEqual({
      path: 'alias',
      type: 'dimension',
      values: { light: dimension(8), dark: dimension(8) },
    });
    expect(
      result.tokens.find((t) => t.path === 'typography.body')?.values.light,
    ).toMatchObject({ fontSize: dimension(8), lineHeight: 1.5 });
  });

  it('re-evaluates light aliases against dark overrides and falls back for unchanged tokens', () => {
    const result = loadTokens([
      file({
        spacing: {
          $type: 'dimension',
          base: { $value: dimension(8) },
          alias: { $value: '{spacing.base}' },
        },
      }),
      file(
        { spacing: { $type: 'dimension', base: { $value: dimension(12) } } },
        'base.dark.json',
      ),
    ]);
    expect(result.diagnostics).toEqual([]);
    expect(
      result.tokens.find((t) => t.path === 'spacing.alias')?.values,
    ).toEqual({ light: dimension(8), dark: dimension(12) });
  });

  it('uses structural JSON ranges even with repeated keys in descriptions and nested groups', () => {
    const input = file({
      $description: 'md',
      spacing: {
        $type: 'dimension',
        md: { $value: dimension(8) },
        nested: { md: { $value: dimension(16) } },
      },
      radius: { $type: 'dimension', md: { $value: dimension(4) } },
    });
    const result = loadTokens([input]);
    expect(result.diagnostics).toEqual([]);
    expect(result.symbols.map((s) => s.name)).toEqual([
      'spacing.md',
      'spacing.nested.md',
      'radius.md',
    ]);
    const offsets = result.symbols.map((s) => s.range.start.offset);
    expect(new Set(offsets).size).toBe(3);
    for (const symbol of result.symbols) {
      expect(
        input.source.slice(symbol.range.start.offset, symbol.range.end.offset),
      ).toBe('md');
      expect(
        input.source
          .split('\n')
          [symbol.range.start.line - 1]?.slice(
            symbol.range.start.column - 1,
            symbol.range.end.column - 1,
          ),
      ).toBe('md');
    }
  });

  it.each([
    ['missing type', { spacing: { md: { $value: dimension(8) } } }],
    [
      'invalid dimension',
      { spacing: { $type: 'dimension', md: { $value: 16 } } },
    ],
    [
      'invalid color',
      { color: { $type: 'color', primary: { $value: '#ffffff' } } },
    ],
    ['invalid number', { number: { $type: 'number', x: { $value: '4' } } }],
    [
      'invalid typography',
      {
        type: {
          $type: 'typography',
          body: { $value: { fontFamily: 'Inter' } },
        },
      },
    ],
    [
      'unknown alias',
      { spacing: { $type: 'dimension', md: { $value: '{spacing.missing}' } } },
    ],
    [
      'alias type mismatch',
      {
        x: { $type: 'number', $value: 8 },
        y: { $type: 'dimension', $value: '{x}' },
      },
    ],
    ['invalid group', { spacing: 4 }],
    ['invalid type', { $type: 4, spacing: {} }],
    ['invalid name', { 'bad.name': { $type: 'number', $value: 1 } }],
  ])('diagnoses %s without throwing', (_label, data) => {
    const result = loadTokens([file(data)]);
    expect(result.diagnostics.length).toBeGreaterThan(0);
    expect(
      result.diagnostics.every(
        (d) => d.code === 'DAC051' && d.range.file === 'ds/tokens/base.json',
      ),
    ).toBe(true);
  });

  it('diagnoses cycles from the failing fixture', () => {
    const source = readFileSync(
      new URL(
        '../../../../fixtures/errors/DAC051-tokens.json',
        import.meta.url,
      ),
      'utf8',
    );
    const result = loadTokens([{ path: 'tokens/DAC051-tokens.json', source }]);
    expect(result.diagnostics.some((d) => d.message.includes('cycle'))).toBe(
      true,
    );
    expect(result.tokens).toEqual([]);
    expect(result.diagnostics).toHaveLength(1);
    const d = result.diagnostics[0]!;
    const catalog = readFileSync(
      new URL('../../../../docs/errors.md', import.meta.url),
      'utf8',
    );
    expect(catalog).toContain(
      `${d.file}:${d.line}:${d.column}: error ${d.code}: ${d.message}\n${d.frame}\n  Hint: ${d.hint}`,
    );
    expect(catalog.indexOf('### DAC051')).toBeLessThan(
      catalog.indexOf('## Scope notes'),
    );
  });

  it('diagnoses malformed JSON with its source offset', () => {
    const result = loadTokens([
      { path: 'tokens/bad.json', source: '{\n "spacing": !\n}' },
    ]);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]?.range.start.line).toBe(2);
  });

  it('rejects duplicate definitions, theme-only additions, and theme type changes', () => {
    const base = file({ n: { $type: 'number', $value: 1 } });
    expect(
      loadTokens([base, { ...base, path: 'tokens/duplicate.json' }])
        .diagnostics[0]?.message,
    ).toContain('Duplicate');
    expect(
      loadTokens([
        file({ n: { $type: 'number', $value: 1 } }, 'base.dark.json'),
      ]).diagnostics[0]?.message,
    ).toContain('no light');
    expect(
      loadTokens([
        base,
        file(
          { n: { $type: 'dimension', $value: dimension(8) } },
          'base.dark.json',
        ),
      ]).diagnostics[0]?.message,
    ).toContain('changes its type');
  });
});

describe('review regressions', () => {
  it('reports one cycle without dependent or unchanged-dark cascades', () => {
    const result = loadTokens([
      file({
        a: { $value: '{b}' },
        b: { $value: '{c}' },
        c: { $value: '{a}' },
        dependent: { $value: '{a}' },
        composite: { $type: 'typography', $value: { fontSize: '{a}' } },
      }),
    ]);
    expect(result.diagnostics.map((d) => d.message)).toEqual([
      'light: Alias cycle from c to a.',
    ]);
  });

  it('skips dependents of invalid values while reporting independent failures', () => {
    const result = loadTokens([
      file({
        a: { $type: 'dimension', $value: 16 },
        b: { $value: '{a}' },
        c: { $value: '{missing}' },
      }),
    ]);
    expect(result.diagnostics.map((d) => d.message)).toEqual([
      'light: Invalid dimension value or alias in a.',
      'light: Cannot resolve alias missing.',
    ]);
  });

  it('reports new dark failures including changed results in inherited definitions', () => {
    const result = loadTokens([
      file({
        a: { $type: 'number', $value: 1 },
        b: { $type: 'number', $value: '{a}' },
      }),
      file(
        { a: { $type: 'dimension', $value: dimension(8) } },
        'base.dark.json',
      ),
    ]);
    expect(
      result.diagnostics.some(
        (d) => d.message === 'dark: Alias b has incompatible type dimension.',
      ),
    ).toBe(true);
  });

  it('reports a dark-file failure even when its message matches light', () => {
    const bad = { a: { $type: 'number', $value: 'bad' } };
    const result = loadTokens([file(bad), file(bad, 'base.dark.json')]);
    expect(result.diagnostics.map((d) => d.message)).toEqual([
      'light: Invalid number value or alias in a.',
      'dark: Invalid number value or alias in a.',
    ]);
  });

  it('lets dark overrides inherit explicit and group types from light', () => {
    const result = loadTokens([
      file({
        spacing: { $type: 'dimension', md: { $value: dimension(8) } },
        n: { $type: 'number', $value: 1 },
      }),
      file(
        { spacing: { md: { $value: dimension(12) } }, n: { $value: 2 } },
        'base.dark.json',
      ),
    ]);
    expect(result.diagnostics).toEqual([]);
    expect(
      result.tokens.find((t) => t.path === 'spacing.md')?.values.dark,
    ).toEqual(dimension(12));
    expect(result.tokens.find((t) => t.path === 'n')?.values.dark).toBe(2);
  });

  it('accepts a leading BOM while retaining original JSON symbol offsets', () => {
    const input = file({ n: { $type: 'number', $value: 1 } });
    input.source = '\uFEFF' + input.source;
    const result = loadTokens([input]);
    expect(result.diagnostics).toEqual([]);
    const span = result.symbols[0]!.range;
    expect(input.source.slice(span.start.offset, span.end.offset)).toBe('n');
    expect(span.start.offset).toBe(input.source.indexOf('"n"') + 1);
    const malformed = loadTokens([
      { path: 'tokens/bad.json', source: '\uFEFF{\n "n": !\n}' },
    ]);
    expect(malformed.diagnostics[0]?.range.start.offset).toBe(9);
  });
});
