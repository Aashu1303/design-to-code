import { expect, test } from 'vitest';
import { resolve } from 'node:path';
import { resolveServer } from './server-path.js';

test.each([
  [
    'configured',
    '/configured/server.mjs',
    '/configured/server.mjs',
    () => false,
  ],
  [
    'workspace',
    '',
    '/repo/packages/lsp/bin/dac-lsp.mjs',
    (path: string) => path.endsWith('dac-lsp.mjs'),
  ],
  [
    'bundled',
    '',
    '/extension/dist/server.js',
    (path: string) => path.endsWith('server.js'),
  ],
  ['fallback', '', 'dac-lsp', () => false],
])(
  'resolves %s server in priority order',
  (_, configured, expected, exists) => {
    const result = resolveServer(
      configured,
      ['/repo'],
      exists,
      '/node',
      '/extension/dist/server.js',
    );
    expect(result.command === '/node' ? result.args[0] : result.command).toBe(
      expected,
    );
  },
);

test('resolves a relative configured server from the first workspace', () => {
  const result = resolveServer('./server', ['/repo'], () => false, '/node');
  expect(result.command).toBe(resolve('/repo/server'));
  expect(result.args).toEqual(['--stdio']);
});

test('ignores workspace and configured paths in untrusted workspaces', () => {
  const result = resolveServer(
    './evil',
    ['/repo'],
    () => true,
    '/node',
    '/extension/dist/server.js',
    false,
  );
  expect(result.command).toBe('/node');
  expect(result.args).toEqual(['/extension/dist/server.js', '--stdio']);
});
