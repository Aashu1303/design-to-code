import { scalingRatio } from '../test-timing.js';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compile } from '../lower/index.js';
import type { Project } from '../ir/schema.js';
import { display } from './text.js';
import { diffProjects, formatDiffJson, formatDiffText } from './index.js';

const root = join(import.meta.dirname, 'fixtures');
function project(
  source: string,
  extra: { path: string; source: string }[] = [],
): Project {
  const result = compile([{ path: 'design.dac', source }, ...extra]);
  expect(result.diagnostics).toEqual([]);
  expect(result.project).toBeDefined();
  return result.project!;
}
describe('semantic diff compiled fixtures', () => {
  it.each(readdirSync(root))('%s', (name) => {
    const dir = join(root, name);
    function load(side: string) {
      const extra = readdirSync(dir)
        .filter((file) => file.startsWith(side + '.') && file.endsWith('.json'))
        .map((file) => ({
          path:
            'tokens/' +
            file
              .slice(side.length + 1)
              .replace(/^tokens\.json$/, 'spacing.json')
              .replace(/^dark\.json$/, 'spacing.dark.json'),
          source: readFileSync(join(dir, file), 'utf8'),
        }));
      return project(readFileSync(join(dir, side + '.dac'), 'utf8'), extra);
    }
    const before = load('before');
    const after = load('after');
    const savedBefore = structuredClone(before),
      savedAfter = structuredClone(after);
    const changes = diffProjects(before, after);
    expect(before).toEqual(savedBefore);
    expect(after).toEqual(savedAfter);
    expect(changes.map((c) => c.kind).sort()).toEqual(
      (
        JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8')) as string[]
      ).sort(),
    );
    expect(diffProjects(before, after)).toEqual(changes);
    expect(changes).toMatchSnapshot();
    expect(formatDiffText(changes)).toMatchSnapshot('text');
    expect(formatDiffText(changes)).not.toContain('undefined');
    for (const line of formatDiffText(changes).split('\n')) {
      const sides = line.match(/\(([^()]*) → ([^()]*)\)/);
      if (sides) expect(sides[1]!.trim()).not.toBe(sides[2]!.trim());
    }
    if (name === 'library-conversion') {
      expect(formatDiffText(changes).split('\n')).toEqual([
        'Design system: AttributeRow is now a library component',
        'Design system: EmptyState is now a library component',
        'Design system: HostCard is now a library component',
      ]);
      const reverse = diffProjects(after, before);
      expect(reverse.map((c) => c.kind)).toEqual([
        'component-changed',
        'component-changed',
        'component-changed',
      ]);
      expect(formatDiffText(reverse)).toBe(
        [
          'Design system: AttributeRow is now composed',
          'Design system: EmptyState is now composed',
          'Design system: HostCard is now composed',
        ].join('\n'),
      );
    }
    expect(JSON.parse(formatDiffJson(changes))).toEqual({
      version: '1',
      changes,
    });
    expect(
      formatDiffText(changes).split('\n').filter(Boolean).length,
    ).toBeGreaterThanOrEqual(changes.length);
    for (const c of changes)
      if (!c.kind.startsWith('token-'))
        expect(c.beforeRange ?? c.afterRange).toBeDefined();
    if (name === 'nested-add')
      expect(formatDiffText(changes)).toBe(
        'ListingDetail: added AttributeRow[Pets] in List[attributes]',
      );
    if (name === 'rotation')
      expect(formatDiffText(changes)).toContain('position 1 → 4');
    if (name === 'composed-slot') {
      const json = JSON.stringify(after);
      expect(json).toContain('Card[1]/Stack[1]/Row[1]/AttributeRow[1]');
      expect(json).toContain('Card[1]/children/AttributeRow[1]');
      expect(
        changes.find((c) => c.kind === 'prop-changed')?.elementId,
      ).toContain('/Stack[1]/Row[1]/AttributeRow[1]');
    }
    if (name === 'inherited-state')
      expect(
        changes.find((c) => c.screen === 'ListingDetail.empty')?.inheritedFrom,
      ).toBe('ListingDetail');
    if (name === 'document-order')
      expect(changes.map((c) => c.path)).toEqual([
        'AttributeRow[Zed].label',
        'AttributeRow[Aardvark].label',
      ]);
    if (name === 'prop')
      expect(changes[0]!.path).toContain('AttributeRow[Rooms]');
  });
  it('keeps authored slots and edits visible through a library conversion', () => {
    const source = readFileSync(join(root, 'composed-slot/before.dac'), 'utf8');
    const converted = source.replace(
      'component Card\n  props\n    children: Slot\n  Stack\n    Row\n      AttributeRow\n        label: "Inner"\n    children',
      'component Card native\n  props\n    children: Slot',
    );
    const before = project(source),
      after = project(converted);
    for (const [a, b] of [
      [before, after],
      [after, before],
    ] as const)
      expect(diffProjects(a, b).map((c) => c.kind)).toEqual([
        'component-changed',
      ]);
    const edited = project(
      converted.replace('label: "Slot"', 'label: "Edited"'),
    );
    const changes = diffProjects(before, edited);
    expect(changes.map((c) => c.kind)).toEqual([
      'component-changed',
      'prop-changed',
    ]);
    expect(formatDiffText(changes)).toContain('("Slot" → "Edited")');
    const removed = project(
      converted.replace('    AttributeRow\n      label: "Slot"\n', ''),
    );
    expect(diffProjects(before, removed).map((c) => c.kind)).toEqual([
      'component-changed',
      'element-removed',
    ]);
  });
  it('reports edits inside component references without echoing the reference', () => {
    const source = readFileSync(
      join(root, 'library-conversion/after.dac'),
      'utf8',
    );
    const dir = join(root, 'library-conversion');
    const tokens = readdirSync(dir)
      .filter((f) => f.startsWith('after.') && f.endsWith('.json'))
      .map((f) => ({
        path: 'tokens/' + f.slice(6),
        source: readFileSync(join(dir, f), 'utf8'),
      }));
    const before = project(source, tokens);
    const after = project(
      source.replace('title: "No details yet"', 'title: "New details"'),
      tokens,
    );
    const changes = diffProjects(before, after);
    expect(
      changes.some(
        (c) => c.kind === 'prop-changed' && c.path.endsWith('.title'),
      ),
    ).toBe(true);
    expect(formatDiffText(changes)).not.toContain(
      'EmptyState.noAttributes → EmptyState.noAttributes',
    );
  });
  it('handles thousands of siblings without insertion churn', () => {
    const header = readFileSync(join(root, 'insert/before.dac'), 'utf8').split(
      'screen ListingDetail',
    )[0]!;
    const makePair = (scale: number) => {
      const rows = Array.from(
        { length: 500 * scale },
        (_, i) => `  AttributeRow\n    label: "Row ${i}"`,
      ).join('\n');
      const before = project(
        header + 'screen ListingDetail\n  targets: [ios/p]\n' + rows + '\n',
      );
      const after = project(
        header +
          'screen ListingDetail\n  targets: [ios/p]\n  AttributeRow\n    label: "New"\n' +
          rows +
          '\n',
      );
      return { before, after };
    };
    const pairs = [makePair(1), makePair(8)];
    expect(
      diffProjects(pairs[1]!.before, pairs[1]!.after).map((c) => c.kind),
    ).toEqual(['element-added']);
    expect(
      scalingRatio((scale) => {
        const { before, after } = pairs[scale === 1 ? 0 : 1]!;
        diffProjects(before, after);
      }),
    ).toBeLessThan(24);
  }, 30_000);
  it('reports token themes separately', () => {
    const before = project(
      readFileSync(join(root, 'unchanged/before.dac'), 'utf8'),
    );
    before.tokens = [
      {
        path: 'spacing.md',
        type: 'dimension',
        values: {
          light: { value: 8, unit: 'px' },
          dark: { value: 8, unit: 'px' },
        },
      },
    ];
    const after = structuredClone(before);
    after.tokens![0]!.values.dark = { value: 16, unit: 'px' };
    expect(diffProjects(before, after).map((c) => [c.kind, c.path])).toEqual([
      ['token-changed', 'spacing.md.dark'],
    ]);
  });
});

describe('human value rendering', () => {
  it.each([
    [{ kind: 'asset', assetKind: 'icon', name: 'heart' }, 'icon heart'],
    [{ kind: 'token', category: 'type', name: 'title' }, 'token type.title'],
    [{ kind: 'string', value: 'Hello' }, '"Hello"'],
    [
      {
        kind: 'list',
        items: [
          { kind: 'string', value: 'a' },
          { kind: 'string', value: 'b' },
        ],
      },
      '["a", "b"]',
    ],
    [['ios/p', 'web/p'], '[ios/p, web/p]'],
    [
      { type: 'color', value: { colorSpace: 'srgb', components: [1, 0, 0] } },
      '#ff0000',
    ],
    [{ colorSpace: 'srgb', components: [0, 0, 0], hex: '#000000' }, '#000000'],
    [{ value: 16, unit: 'px' }, '16px'],
    [undefined, 'none'],
  ] as const)('renders %j', (value, expected) => {
    expect(display(value as Parameters<typeof display>[0])).toBe(expected);
  });
});
