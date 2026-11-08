import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compile } from '../lower/index.js';
import type { Project } from '../ir/schema.js';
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
          path: file.endsWith('.dark.json')
            ? 'tokens/spacing.dark.json'
            : 'tokens/spacing.json',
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
    expect(JSON.parse(formatDiffJson(changes))).toEqual({
      version: '1',
      changes,
    });
    expect(formatDiffText(changes).split('\n').filter(Boolean)).toHaveLength(
      changes.length,
    );
    for (const c of changes)
      if (c.kind !== 'token-changed')
        expect(c.beforeRange ?? c.afterRange).toBeDefined();
    if (name === 'prop')
      expect(changes[0]!.path).toContain('AttributeRow[Rooms]');
  });
  it('handles thousands of siblings without insertion churn', () => {
    const header = readFileSync(join(root, 'insert/before.dac'), 'utf8').split(
      'screen ListingDetail',
    )[0]!;
    const rows = Array.from(
      { length: 4000 },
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
    const start = performance.now();
    expect(diffProjects(before, after).map((c) => c.kind)).toEqual([
      'element-added',
    ]);
    expect(performance.now() - start).toBeLessThan(1500);
  });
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
