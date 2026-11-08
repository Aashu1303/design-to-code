import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
const version = readFileSync('packages/zed/extension.toml', 'utf8').match(
  /^version = "([^"]+)"/m,
)[1];
mkdirSync('dist', { recursive: true });
execFileSync('tar', [
  '--exclude=target',
  '--exclude=grammars',
  '--exclude=extension.wasm',
  '-czf',
  `dist/dac-zed-${version}.tar.gz`,
  '-C',
  'packages',
  'zed',
]);
