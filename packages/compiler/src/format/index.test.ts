import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

import { parse } from '../parser/index.js';
import { format } from './index.js';

const root = new URL('../../../../fixtures/', import.meta.url).pathname;
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? walk(join(dir, e.name))
      : e.name.endsWith('.dac')
        ? [join(dir, e.name)]
        : [],
  );
const strip = (v: unknown): unknown =>
  JSON.parse(JSON.stringify(v, (k, x) => (k === 'range' ? undefined : x)));

const listing = walk(join(root, 'listing'));
const cases = readdirSync(join(root, 'format'))
  .filter((f) => f.endsWith('.before.dac'))
  .map((f) => f.replace('.before.dac', ''));

describe('format', () => {
  test.each(cases)('case %s', (name) => {
    const before = readFileSync(
      join(root, 'format', `${name}.before.dac`),
      'utf8',
    );
    const after = readFileSync(
      join(root, 'format', `${name}.after.dac`),
      'utf8',
    );
    const once = format(before, name);
    expect(once.diagnostics).toEqual([]);
    expect(once.text).toBe(after);
    expect(format(once.text).text).toBe(once.text);
  });

  test.each(listing)(
    'listing fixture is canonical and round-trips: %s',
    (path) => {
      const src = readFileSync(path, 'utf8');
      const out = format(src, path);
      expect(out.text).toBe(src);
      expect(strip(parse(out.text).ast)).toEqual(strip(parse(src).ast));
    },
  );

  test('round trip keeps AST for format cases (sorted properties aside)', () => {
    const src = readFileSync(
      join(root, 'format', 'components.before.dac'),
      'utf8',
    );
    const out = format(src).text;
    expect(strip(parse(out).ast)).toEqual(strip(parse(src).ast));
  });

  test('broken file returns source unchanged plus diagnostics', () => {
    const src = 'screen\n  Text\n';
    const out = format(src, 'bad.dac');
    expect(out.text).toBe(src);
    expect(out.diagnostics.length).toBeGreaterThan(0);
  });

  test('comments inside strings are not comments', () => {
    const src =
      'screen A\n  targets: [ios/iphone-15]\n  Text\n    text: "a # b"  # real\n';
    expect(format(src).text).toBe(
      'screen A\n  targets: [ios/iphone-15]\n  Text\n    text: "a # b"  # real\n',
    );
  });

  test('comments move with reordered properties', () => {
    const src =
      'screen A\n  targets: [ios/iphone-15]\n  Text\n    text: "a"\n    # the id\n    id: t\n';
    expect(format(src).text).toBe(
      'screen A\n  targets: [ios/iphone-15]\n  Text\n    # the id\n    id: t\n    text: "a"\n',
    );
  });

  test('propertyOrder hook sorts by DS order', () => {
    const src =
      'screen A\n  targets: [ios/iphone-15]\n  Text\n    b: 1\n    a: 2\n    c: 3\n';
    const out = format(src, 'x', { propertyOrder: () => ['a', 'b'] }).text;
    expect(out).toBe(
      'screen A\n  targets: [ios/iphone-15]\n  Text\n    a: 2\n    b: 1\n    c: 3\n',
    );
    expect(format(out, 'x', { propertyOrder: () => ['a', 'b'] }).text).toBe(
      out,
    );
  });

  test('nested EOF comment keeps its block indent', () => {
    const src =
      'screen A\n  targets: [ios/iphone-15]\n  Stack\n    Row\n      Text\n        text: "a"\n      # in row\n    # in stack\n# top\n';
    expect(format(src).text).toBe(src);
    expect(
      format(
        'screen A\n  targets: [ios/iphone-15]\n  Text\n    text: "a"\n          # deep\n',
      ).text,
    ).toBe(
      'screen A\n  targets: [ios/iphone-15]\n  Text\n    text: "a"\n    # deep\n',
    );
  });

  test('empty source stays empty', () => {
    expect(format('').text).toBe('');
  });
});
