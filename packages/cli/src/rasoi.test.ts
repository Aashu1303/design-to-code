import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';
import { Bundle } from '@dac/figma-plugin';
import { run } from './index.js';

const project = resolve(import.meta.dirname, '../../../examples/rasoi');
const make = () => {
  const out: string[] = [],
    err: string[] = [];
  return {
    out,
    err,
    io: { out: (s: string) => out.push(s), err: (s: string) => err.push(s) },
  };
};

test('rasoi checks with 0 errors and 0 warnings', () => {
  const { io, out } = make();
  expect(run(['check', project], io)).toBe(0);
  expect(out.join('\n')).toContain('0 errors, 0 warnings');
});

test('rasoi is formatted', () => {
  const { io } = make();
  expect(run(['fmt', '--check', project], io)).toBe(0);
});

test('rasoi exports a bundle with a real key for every component', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dac-rasoi-'));
  try {
    const file = join(dir, 'bundle.json');
    expect(run(['export', 'figma', project, '-o', file], make().io)).toBe(0);
    const bundle = Bundle.parse(JSON.parse(readFileSync(file, 'utf8')));
    const keys = Object.entries(bundle.figmaKeys);
    expect(keys).toHaveLength(22);
    for (const [, key] of keys) expect(key).toMatch(/^[0-9a-f]{40}$/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
