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

test('prints a labelled forecast and emits a single JSON report for tools', () => {
  const { dir, io, out } = setup();
  const output = join(dir, 'bundle.json');
  const project = new URL('../../../fixtures/listing', import.meta.url)
    .pathname;
  expect(run(['export', 'figma', project, '-o', output, '--json'], io)).toBe(0);
  expect(out).toHaveLength(1);
  expect(JSON.parse(out[0]!)).toMatchObject({
    mode: 'forecast',
    output,
    target: 0.9,
    elements: 180,
    native: 138,
    composed: 0,
    primitives: 42,
    instances: 138,
    placeholders: 0,
    passes: true,
    unmapped: expect.arrayContaining([
      expect.objectContaining({
        kind: 'property-gap',
        component: 'IconButton',
        file: expect.any(String),
        line: expect.any(Number),
        id: expect.any(String),
        reason: expect.stringContaining('icon'),
      }),
    ]),
  });
  const forecast = JSON.parse(out[0]!);
  expect(forecast.unmapped).toHaveLength(42);
  expect(
    forecast.unmapped.every((u: { kind: string }) => u.kind === 'property-gap'),
  ).toBe(true);
  out.length = 0;
  expect(run(['export', 'figma', project, '-o', output], io)).toBe(0);
  expect(out[0]).toContain('Forecast fidelity: 100.0%');
  expect(out[0]).toContain('## Property gaps');
  expect(out[0]!.match(/^- /gm)).toHaveLength(7);
  expect(out[0]).toContain('6 occurrences');
  expect(out[0]).toContain('Mapping-only forecast');
});

test('missing mappings still export a usable bundle and appear as forecast placeholders', () => {
  const { dir, io, out, err } = setup();
  writeFileSync(
    join(dir, 'test.dac'),
    'use acme-ds@3.2\n\ncomponent Button native\n  props\n    label: Text = "OK"\n\nscreen Demo\n  targets: [web/desktop]\n  Button\n',
  );
  const output = join(dir, 'bundle.json');
  expect(
    run(['export', 'figma', dir, '-o', output, '--json'], io),
    err.join('\n'),
  ).toBe(0);
  expect(JSON.parse(out[0]!)).toMatchObject({
    mode: 'forecast',
    instances: 0,
    placeholders: 1,
    share: 0,
    unmapped: [
      expect.objectContaining({
        kind: 'blocking',
        component: 'Button',
        reason: 'No mapping for Button',
      }),
    ],
  });
  expect(
    Bundle.parse(JSON.parse(readFileSync(output, 'utf8'))).figmaKeys,
  ).toEqual({});
});
