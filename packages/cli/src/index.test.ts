import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, expect, test } from 'vitest';

import { run } from './index.js';

const messy = 'screen A\n  targets:[ios/iphone-15]\n  Text\n    text:"x"\n';
const clean = 'screen A\n  targets: [ios/iphone-15]\n  Text\n    text: "x"\n';
let dir: string;
let out: string[];
let err: string[];
const io = { out: (l: string) => out.push(l), err: (l: string) => err.push(l) };

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'dac-cli-'));
  mkdirSync(join(dir, 'sub'));
  writeFileSync(join(dir, 'a.dac'), messy);
  writeFileSync(join(dir, 'sub', 'b.dac'), clean);
  out = [];
  err = [];
});

test('fmt writes files given a directory', () => {
  expect(run(['fmt', dir], io)).toBe(0);
  expect(readFileSync(join(dir, 'a.dac'), 'utf8')).toBe(clean);
  expect(out).toEqual([`formatted ${join(dir, 'a.dac')}`]);
  expect(run(['fmt', dir], io)).toBe(0);
});

test('fmt accepts globs', () => {
  expect(run(['fmt', join(dir, '**/*.dac')], io)).toBe(0);
  expect(readFileSync(join(dir, 'a.dac'), 'utf8')).toBe(clean);
});

test('fmt --check lists unformatted files, exits 1 and does not write', () => {
  expect(run(['fmt', '--check', dir], io)).toBe(1);
  expect(out).toEqual([join(dir, 'a.dac')]);
  expect(readFileSync(join(dir, 'a.dac'), 'utf8')).toBe(messy);
});

test('fmt --check passes on formatted files', () => {
  run(['fmt', dir], io);
  out = [];
  expect(run(['fmt', '--check', dir], io)).toBe(0);
  expect(out).toEqual([]);
});

test('fmt reports parse errors and leaves the file alone', () => {
  const bad = 'screen\n';
  writeFileSync(join(dir, 'bad.dac'), bad);
  expect(run(['fmt', join(dir, 'bad.dac')], io)).toBe(1);
  expect(err[0]).toContain('bad.dac:');
  expect(readFileSync(join(dir, 'bad.dac'), 'utf8')).toBe(bad);
});

test('usage errors', () => {
  expect(run(['fmt'], io)).toBe(2);
  expect(run(['fmt', join(dir, 'none*.dac')], io)).toBe(2);
  expect(run(['nope'], io)).toBe(2);
  expect(run(['preview', 'a', 'b'], io)).toBe(2);
  expect(run(['preview', join(dir, 'missing')], io)).toBe(2);
  expect(run(['preview', '--port', 'x', dir], io)).toBe(2);
});

test('dac bin runs through the declared dependencies', () => {
  const cli = new URL('..', import.meta.url).pathname;
  const listing = new URL('../../../fixtures/listing', import.meta.url)
    .pathname;
  const output = execFileSync(
    join(cli, 'bin/dac.mjs'),
    ['fmt', '--check', listing],
    {
      encoding: 'utf8',
    },
  );
  expect(output).toBe('');
});
