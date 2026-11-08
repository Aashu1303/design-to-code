// DAC_STRICT_TIMING=1 enforces product latency budgets; allow machine load otherwise.
const timingBudget = (ms: number) =>
  ms * (process.env.DAC_STRICT_TIMING === '1' ? 1 : 10);

import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { run } from './index.js';

const listing = resolve(import.meta.dirname, '../../../fixtures/listing');
const tmp = mkdtempSync(join(tmpdir(), 'dac-history-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function git(cwd: string, ...args: string[]) {
  return execFileSync(
    'git',
    ['-c', 'user.name=Test Author', '-c', 'user.email=t@example.com', ...args],
    { cwd, encoding: 'utf8', env: { PATH: process.env.PATH ?? '' } },
  ).trim();
}
const commit = (cwd: string, message: string) => {
  git(cwd, 'add', '-A');
  git(cwd, 'commit', '-q', '-m', message);
};
const edit = (file: string, from: string, to: string) => {
  const source = readFileSync(file, 'utf8');
  if (!source.includes(from)) throw new Error(`${from} not in ${file}`);
  writeFileSync(file, source.replace(from, to));
};

function cli(...argv: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = run(argv, {
    out: (l) => out.push(l),
    err: (l) => err.push(l),
  });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

const repo = join(tmp, 'repo');
const project = join(repo, 'design'); // the project is a subfolder of the repository
const detail = join(project, 'screens/ListingDetail.dac');
let broken = '';
let fixed = '';

beforeAll(() => {
  mkdirSync(project, { recursive: true });
  cpSync(join(listing, 'ds'), join(project, 'ds'), { recursive: true });
  cpSync(join(listing, 'screens'), join(project, 'screens'), {
    recursive: true,
  });
  writeFileSync(join(repo, 'README.md'), 'not design\n');
  git(repo, 'init', '-q', '-b', 'main');
  commit(repo, 'Initial design');
  edit(
    detail,
    '    HostCard\n      name: "Meera Rao"',
    '    HostCard\n      name: "Meera Rao"\n      since: "Host since 2021"\n    HostCard\n      name: "Second host"',
  );
  edit(detail, '      since: "Host since 2021"\n    HostCard', '    HostCard');
  commit(repo, 'Add HostCard');
  edit(detail, 'Button.primary', 'Button.secondary');
  commit(repo, 'Change variant');
  edit(
    detail,
    '  state saved',
    '  state busy\n    save\n      icon: heart\n\n  state saved',
  );
  commit(repo, 'Add state');
  edit(
    detail,
    '    HostCard\n      name: "Second host"',
    '    HostCard\n      name: "Second host"\n      on tap: go ContactSheet as sheet',
  );
  commit(repo, 'Add navigation');
  writeFileSync(join(repo, 'README.md'), 'still not design\n');
  commit(repo, 'Docs only');
  edit(
    detail,
    '      AttributeRow\n        icon: bed\n        label: "Bedrooms"\n        value: "2"\n',
    '',
  );
  edit(
    detail,
    '        value: "1 Dec"\n',
    '        value: "1 Dec"\n      AttributeRow\n        icon: bed\n        label: "Bedrooms"\n        value: "2"\n',
  );
  commit(repo, 'Reorder rows');
  renameSync(detail, join(project, 'screens/Detail.dac'));
  commit(repo, 'Rename file');
  writeFileSync(join(project, 'screens/Detail.dac'), 'screen {{{\n');
  commit(repo, 'Break it');
  broken = git(repo, 'rev-parse', 'HEAD');
  git(repo, 'checkout', '-q', 'HEAD~1', '--', 'design');
  commit(repo, 'Fix it');
  fixed = git(repo, 'rev-parse', 'HEAD');
  edit(
    join(project, 'ds/components/Button.dac'),
    'variant secondary\n    tone: secondary',
    'variant secondary\n    tone: ghost',
  );
  commit(repo, 'Restyle button');
});

describe('dac diff', () => {
  test('working tree matches HEAD: no changes, exit 0', () => {
    const r = cli('diff', project);
    expect(r).toEqual({ code: 0, out: 'No design changes.', err: '' });
  });

  test('uncommitted edit shows against HEAD', () => {
    const file = join(project, 'screens/Detail.dac');
    const before = readFileSync(file, 'utf8');
    edit(file, '"Contact owner"', '"Message owner"');
    const r = cli('diff', project);
    writeFileSync(file, before);
    expect(r.code).toBe(0);
    expect(r.out).toContain('Contact owner');
    expect(r.out).toContain('Message owner');
  });

  test('two revisions', () => {
    const r = cli('diff', 'HEAD~10', 'HEAD~9', project);
    expect(r.code).toBe(0);
    expect(r.out).toContain('added HostCard');
  });

  test('variant, state, navigation, reorder', () => {
    expect(cli('diff', 'HEAD~9', 'HEAD~8', project).out).toMatch(
      /Button.*primary.*secondary|variant/,
    );
    expect(cli('diff', 'HEAD~8', 'HEAD~7', project).out).toContain(
      'state added busy',
    );
    expect(cli('diff', 'HEAD~7', 'HEAD~6', project).out).toMatch(
      /navigation changed/,
    );
    expect(cli('diff', 'HEAD~6', 'HEAD~5', project).out).toBe(
      'No design changes.',
    );
    expect(cli('diff', 'HEAD~5', 'HEAD~4', project).out).toMatch(
      /element moved/,
    );
  });

  test('a renamed file is not a design change', () => {
    expect(cli('diff', 'HEAD~4', 'HEAD~3', project)).toMatchObject({
      code: 0,
      out: 'No design changes.',
    });
  });

  test('<rev> followed by a project path', () => {
    const r = cli('diff', 'HEAD~9', project);
    expect(r.code).toBe(0);
    expect(r.err).toBe('');
    expect(r.out).toContain('Design system');
    expect(cli('diff', '--json', 'HEAD~10', project).out).toContain(
      '"revisions"',
    );
  });

  test('--json adds revision info to the v1 contract', () => {
    const r = cli('diff', '--json', 'HEAD~10', 'HEAD~9', project);
    const json = JSON.parse(r.out) as {
      version: string;
      changes: unknown[];
      revisions: { before: string; after: string };
    };
    expect(json.version).toBe('1');
    expect(json.changes.length).toBeGreaterThan(0);
    expect(json.revisions.before).toMatch(/^[0-9a-f]{40}$/);
    expect(json.revisions.after).toMatch(/^[0-9a-f]{40}$/);
    const wt = JSON.parse(cli('diff', '--json', project).out) as {
      revisions: { after: null };
    };
    expect(wt.revisions.after).toBeNull();
  });

  test('a revision that does not compile names its side, exit 1', () => {
    const r = cli('diff', fixed, broken, project);
    expect(r.code).toBe(1);
    expect(r.err).toContain(`${broken} does not compile`);
    const other = cli('diff', broken, fixed, project);
    expect(other.code).toBe(1);
    expect(other.err).toContain(`${broken} does not compile`);
    expect(other.err).toMatch(/error DAC\d+/);
  });

  test('relative revision names work for broken revisions too', () => {
    const r = cli('diff', 'HEAD~3', 'HEAD~2', project);
    expect(r.code).toBe(1);
    expect(r.err).toContain('does not compile');
  });

  test('usage and git errors exit 2', () => {
    expect(cli('diff', 'nope', 'HEAD', project).code).toBe(2);
    expect(cli('diff', '--oops', project).code).toBe(2);
    expect(cli('diff', '-x', 'HEAD', project).code).toBe(2);
    expect(cli('diff', 'a', 'b', project, 'extra').code).toBe(2);
    const plain = mkdtempSync(join(tmp, 'plain-'));
    const r = cli('diff', plain);
    expect(r.code).toBe(2);
    expect(r.err).toContain('not inside a git repository');
  });

  test('does not touch the working tree', () => {
    expect(git(repo, 'status', '--porcelain')).toBe('');
  });
});

describe('dac log', () => {
  test('lists commits that changed the screen, newest first', () => {
    const r = cli('log', 'ListingDetail', project, '-n', '20');
    expect(r.code).toBe(0);
    const subjects = r.out
      .split('\n')
      .filter((l) => /^[0-9a-f]{7,} /.test(l))
      .map((l) => l.replace(/^\S+ \S+ Test Author {2}/, ''));
    expect(subjects).toEqual([
      'Restyle button',
      'Fix it',
      'Break it',
      'Reorder rows',
      'Add navigation',
      'Add state',
      'Change variant',
      'Add HostCard',
      'Initial design',
    ]);
    expect(r.out).toContain('Test Author');
    expect(r.out).toMatch(/\d{4}-\d\d-\d\d/);
  });

  test('a DS change that alters the screen counts, one that does not is skipped', () => {
    const r = cli('log', 'ListingDetail', project, '-n', '1');
    expect(r.out).toContain('Restyle button');
    expect(r.out).toMatch(/Button\[Contact owner\]/);
    expect(cli('log', 'ContactSheet', project, '-n', '5').out).not.toContain(
      'Restyle button',
    );
  });

  test('summary has at most three lines', () => {
    const r = cli('log', 'ListingDetail', project, '-n', '20', '--json');
    const { entries } = JSON.parse(r.out) as {
      entries: { subject: string; summary: string[]; compiles: boolean }[];
    };
    for (const e of entries) expect(e.summary.length).toBeLessThanOrEqual(3);
    const initial = entries.find((e) => e.subject === 'Initial design')!;
    expect(initial.summary[0]).toContain('screen added');
  });

  test('broken revisions are listed, flagged and not compared', () => {
    const { entries } = JSON.parse(
      cli('log', 'ListingDetail', project, '-n', '20', '--json').out,
    ) as { entries: { subject: string; compiles: boolean }[] };
    expect(entries.find((e) => e.subject === 'Break it')?.compiles).toBe(false);
    expect(entries.find((e) => e.subject === 'Restyle button')?.compiles).toBe(
      true,
    );
  });

  test('-n limits matching commits', () => {
    const { entries } = JSON.parse(
      cli('log', 'ListingDetail', project, '-n', '2', '--json').out,
    ) as { entries: unknown[] };
    expect(entries).toHaveLength(2);
  });

  test('unknown screen, usage errors', () => {
    expect(cli('log', 'Nothing', project).out).toBe(
      'No commits changed Nothing.',
    );
    expect(cli('log').code).toBe(2);
    expect(cli('log', 'ListingDetail', project, '-n', '0').code).toBe(2);
  });
});

test('log over 50 commits is fast', () => {
  const big = join(tmp, 'big');
  mkdirSync(join(big, 'screens'), { recursive: true });
  cpSync(join(listing, 'ds'), join(big, 'ds'), { recursive: true });
  cpSync(join(listing, 'screens'), join(big, 'screens'), { recursive: true });
  git(big, 'init', '-q', '-b', 'main');
  commit(big, 'start');
  const file = join(big, 'screens/ListingDetail.dac');
  for (let i = 0; i < 50; i++) {
    edit(file, i === 0 ? '"Listing"' : `"Listing ${i - 1}"`, `"Listing ${i}"`);
    commit(big, `edit ${i}`);
  }
  const started = performance.now();
  const r = cli('log', 'ListingDetail', big, '-n', '100', '--json');
  const elapsed = performance.now() - started;
  expect(r.code).toBe(0);
  expect((JSON.parse(r.out) as { entries: unknown[] }).entries).toHaveLength(
    51,
  );
  expect(elapsed).toBeLessThan(timingBudget(3000));
}, 120_000);
