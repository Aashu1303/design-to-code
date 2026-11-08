import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

import type { Io } from './index.js';
import { dacLive } from './live.js';

const appRoot = resolve(import.meta.dirname, '../../../apps/preview');

export async function startPreview(root: string, port?: number) {
  // Loaded on demand so check and fmt don't pay for Vite.
  const { createServer } = await import('vite');
  const server = await createServer({
    root: appRoot,
    plugins: [dacLive(resolve(root))],
    server: port === undefined ? {} : { port },
  });
  await server.listen();
  return server;
}

export function preview(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    options: { port: { type: 'string' } },
    allowPositionals: true,
  });
  if (positionals.length > 1) {
    io.err('dac preview: give at most one path.');
    return 2;
  }
  const root = positionals[0] ?? '.';
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    io.err(`dac preview: ${root} is not a directory.`);
    return 2;
  }
  const port = values.port === undefined ? undefined : Number(values.port);
  if (port !== undefined && !Number.isInteger(port)) {
    io.err('dac preview: --port must be a number.');
    return 2;
  }
  startPreview(root, port).then(
    (server) => {
      for (const url of server.resolvedUrls?.local ?? []) io.out(url);
    },
    (e: unknown) => {
      io.err(`dac preview: ${e instanceof Error ? e.message : String(e)}`);
      process.exitCode = 2;
    },
  );
  return 0;
}
