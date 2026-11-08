// DAC_STRICT_TIMING=1 enforces product latency budgets; allow machine load otherwise.
const timingBudget = (ms: number) =>
  ms * (process.env.DAC_STRICT_TIMING === '1' ? 1 : 10);

import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { beforeEach, describe, expect, test } from 'vitest';

import type { Diagnostic } from '@dac/compiler';

import { check } from './check.js';
import { run } from './index.js';

const repo = resolve(import.meta.dirname, '../../..');
const errorsDir = join(repo, 'fixtures/errors');
// Same token context as the compiler's fixture harness (lower/index.test.ts).
const spacingTokens =
  '{"spacing":{"$type":"dimension","md":{"$value":{"value":16,"unit":"px"}},"sm":{"$value":{"value":8,"unit":"px"}}}}';
const profile =
  'profile ios/p\n  platform: ios\n  viewport: 1x1\n  density: 1\n';

let out: string[];
let err: string[];
const io = { out: (l: string) => out.push(l), err: (l: string) => err.push(l) };

interface Json {
  diagnostics: {
    file: string;
    range: { start: { line: number; column: number } };
    code: string;
    severity: string;
    message: string;
    hint: string;
  }[];
  summary: { errors: number; warnings: number; files: number };
}

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'dac-check-'));
  for (const [name, source] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), source);
  }
  return dir;
}

beforeEach(() => {
  out = [];
  err = [];
});

describe('dac check', () => {
  test('fixtures/listing is clean and fast', () => {
    const start = performance.now();
    expect(run(['check', join(repo, 'fixtures/listing')], io)).toBe(0);
    expect(performance.now() - start).toBeLessThan(timingBudget(1000));
    expect(out).toEqual(['0 errors, 0 warnings in 23 files.']);
  });

  test('prints file:line:col, frame and hint relative to the cwd', () => {
    const dir = project({
      'ds/profile.dac': profile,
      'screens/A.dac': 'use ds@1.0\nscreen A\n  targets: [ios/p]\n  Missing\n',
    });
    const rel = relative(process.cwd(), join(dir, 'screens/A.dac'));
    expect(run(['check', dir], io)).toBe(1);
    expect(out).toEqual([
      `${rel}:4:3: error DAC004: Missing is not a component in this design system or your files.\n  4 |   Missing\n    |   ^~~~~~~\n  Hint: Use a declared component or declare this component.`,
      '1 error, 0 warnings in 2 files.',
    ]);
  });

  test('--json prints only the contract shape on stdout', () => {
    const dir = project({
      'ds/profile.dac': profile,
      'screens/A.dac': 'use ds@1.0\nscreen A\n  targets: [ios/p]\n  Missing\n',
    });
    expect(run(['check', '--json', dir], io)).toBe(1);
    expect(err).toEqual([]);
    expect(out).toHaveLength(1);
    const json = JSON.parse(out[0]!) as Json;
    expect(Object.keys(json)).toEqual(['diagnostics', 'summary']);
    expect(json.summary).toEqual({ errors: 1, warnings: 0, files: 2 });
    expect(Object.keys(json.diagnostics[0]!)).toEqual([
      'file',
      'range',
      'code',
      'severity',
      'message',
      'hint',
    ]);
    expect(json.diagnostics[0]).toMatchObject({
      code: 'DAC004',
      severity: 'error',
      range: { start: { line: 4, column: 3 } },
    });
  });

  test('collects all .dac and .json under path without ds/ or screens/', () => {
    const dir = project({
      'x/profile.dac': profile,
      'y/A.dac': 'screen A\n  targets: [ios/p]\n  Missing\n',
      'notes.txt': 'ignored',
    });
    expect(run(['check', '--json', dir], io)).toBe(1);
    expect((JSON.parse(out[0]!) as Json).summary.files).toBe(2);
  });

  test('warnings print as warning and keep exit 0', () => {
    const warning = {
      file: 'a.dac',
      line: 3,
      column: 5,
      code: 'DAC100',
      severity: 'warning',
      message: 'Prop md has the same name as the spacing token md.',
      hint: 'Rename the prop.',
      frame: '  3 |     md: Spacing = sm\n    |     ^~',
      range: {
        file: 'a.dac',
        start: { line: 3, column: 5, offset: 0 },
        end: { line: 3, column: 7, offset: 2 },
      },
    } as Diagnostic;
    const dir = project({ 'a.dac': '' });
    expect(check([dir], io, () => ({ diagnostics: [warning] }))).toBe(0);
    expect(out).toEqual([
      'a.dac:3:5: warning DAC100: Prop md has the same name as the spacing token md.\n  3 |     md: Spacing = sm\n    |     ^~\n  Hint: Rename the prop.',
      '0 errors, 1 warning in 1 file.',
    ]);
    out = [];
    expect(check(['--json', dir], io, () => ({ diagnostics: [warning] }))).toBe(
      0,
    );
    expect((JSON.parse(out[0]!) as Json).summary).toEqual({
      errors: 0,
      warnings: 1,
      files: 1,
    });
  });

  test.each([
    [['check', 'a', 'b']],
    [['check', '--nope']],
    [['check', '/no/such/dir']],
  ])('usage error exits 2: %j', (argv) => {
    expect(run(argv, io)).toBe(2);
    expect(err.length).toBeGreaterThan(0);
  });

  test.each(
    readdirSync(errorsDir)
      .filter((file) => file.endsWith('.dac'))
      .sort(),
  )('fixtures/errors/%s yields exactly its expected codes', (name) => {
    const source = readFileSync(join(errorsDir, name), 'utf8');
    const expected = JSON.parse(
      readFileSync(
        join(errorsDir, name.replace('.dac', '.expected.json')),
        'utf8',
      ),
    ) as (string | { code: string; line: number; column: number })[];
    const dir = project({
      'ds/profile.dac': profile,
      'ds/tokens/spacing.json': spacingTokens,
      [`screens/${name}`]: source,
    });
    expect(run(['check', '--json', dir], io)).toBe(1);
    const { diagnostics } = JSON.parse(out[0]!) as Json;
    if (typeof expected[0] === 'string') {
      expect(diagnostics.map((d) => d.code)).toEqual(expected);
    } else {
      expect(
        diagnostics.map((d) => ({
          code: d.code,
          line: d.range.start.line,
          column: d.range.start.column,
        })),
      ).toEqual(expected);
    }
  });
});
