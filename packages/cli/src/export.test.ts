import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { Bundle } from '@dac/figma-plugin';
import { run } from './index.js';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});
function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'dac-export-'));
  dirs.push(dir);
  const out: string[] = [],
    err: string[] = [];
  return {
    dir,
    out,
    err,
    io: { out: (s: string) => out.push(s), err: (s: string) => err.push(s) },
  };
}
test('exports the listing project to a validated bundle with DS keys and all profiles', () => {
  const { dir, io } = setup();
  const output = join(dir, 'bundle.json');
  expect(
    run(
      [
        'export',
        'figma',
        new URL('../../../fixtures/listing', import.meta.url).pathname,
        '-o',
        output,
      ],
      io,
    ),
  ).toBe(0);
  const bundle = Bundle.parse(JSON.parse(readFileSync(output, 'utf8')));
  expect(bundle.ir.screens.some((s) => s.name === 'ListingDetail')).toBe(true);
  expect(bundle.profiles).toHaveLength(3);
  expect(bundle.figmaKeys.Button).toBe('placeholder-Button');
  expect(bundle.ir.tokens?.length).toBeGreaterThan(0);
});
test('compiler diagnostics prevent overwriting the destination', () => {
  const { dir, io, err } = setup();
  const output = join(dir, 'bundle.json');
  writeFileSync(join(dir, 'bad.dac'), 'screen Broken\n  Unknown\n');
  writeFileSync(output, 'keep');
  expect(run(['export', 'figma', dir, '-o', output], io)).toBe(1);
  expect(err.join('\n')).toContain('DAC');
  expect(readFileSync(output, 'utf8')).toBe('keep');
});
test('rejects invalid command, paths and options without writing output', () => {
  const { dir, io } = setup();
  for (const args of [
    ['svg'],
    ['figma', join(dir, 'missing')],
    ['figma', dir, dir],
    ['figma', '--unknown'],
  ])
    expect(run(['export', ...args], io)).toBe(2);
});
