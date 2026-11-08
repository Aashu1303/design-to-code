import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { createServer } from './server.js';

const root = resolve(process.argv[2] ?? '.');
if (!existsSync(root) || !statSync(root).isDirectory()) {
  process.stderr.write(`dac-mcp: ${root} is not a directory.\n`);
  process.exit(2);
}
await createServer(root).connect(new StdioServerTransport());
