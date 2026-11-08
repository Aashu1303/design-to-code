import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, expect, test } from 'vitest';

import { GitError, Repo, screenHistory } from './index.js';

const listing = resolve(import.meta.dirname, '../../../fixtures/listing');
const tmp = mkdtempSync(join(tmpdir(), 'dac-history-pkg-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const git = (cwd: string, ...args: string[]) =>
  execFileSync(
    'git',
    ['-c', 'user.name=T', '-c', 'user.email=t@example.com', ...args],
    { cwd, stdio: 'pipe', env: { PATH: process.env.PATH ?? '' } },
  );

test('Repo reads a subfolder project from git and screenHistory follows a variant', () => {
  const project = join(tmp, 'repo/design');
  mkdirSync(project, { recursive: true });
  cpSync(join(listing, 'ds'), join(project, 'ds'), { recursive: true });
  cpSync(join(listing, 'screens'), join(project, 'screens'), {
    recursive: true,
  });
  git(join(tmp, 'repo'), 'init', '-q', '-b', 'main');
  git(join(tmp, 'repo'), 'add', '-A');
  git(join(tmp, 'repo'), 'commit', '-q', '-m', 'one');
  const file = join(project, 'screens/ListingDetail.empty.dac');
  writeFileSync(
    file,
    readFileSync(file, 'utf8')
      .replace('"No', '"Nothing')
      .replace('"Nothing', '"No'),
  );
  const repo = new Repo(project);
  expect(repo.prefix).toBe('design');
  expect(repo.at(repo.resolve('HEAD')).ok).toBe(true);
  expect(screenHistory(repo, 'ListingDetail.empty', 5)[0]?.subject).toBe('one');
  expect(() => repo.resolve('-x')).toThrow(GitError);
  expect(() => new Repo(tmp)).toThrow('not inside a git repository');
});
