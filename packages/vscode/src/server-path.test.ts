import { expect, test } from 'vitest';
import { resolve } from 'node:path';
import { resolveServer } from './server-path.js';

test('resolves repository server scripts with node', () => {
  const result = resolveServer(
    '',
    ['/repo'],
    (path) => path === '/repo/packages/lsp/bin/dac-lsp.mjs',
    '/node',
  );
  expect(result).toEqual({
    command: '/node',
    args: ['/repo/packages/lsp/bin/dac-lsp.mjs', '--stdio'],
    label: '/repo/packages/lsp/bin/dac-lsp.mjs',
  });
});

test('resolves a relative configured server from the first workspace', () => {
  const result = resolveServer('./server', ['/repo'], () => false, '/node');
  expect(result.command).toBe(resolve('/repo/server'));
  expect(result.args).toEqual(['--stdio']);
});

test('resolves the bundled server after the workspace server', () => {
  const result = resolveServer(
    '',
    ['/repo'],
    (path) => path === '/extension/dist/server.js',
    '/node',
    '/extension/dist/server.js',
  );
  expect(result).toEqual({
    command: '/node',
    args: ['/extension/dist/server.js', '--stdio'],
    label: 'bundled language server',
  });
});
