import { existsSync, statSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { Repo, formatHistory, screenHistory } from '@dac/history';
import type { Io } from './index.js';

export function log(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    options: {
      json: { type: 'boolean' },
      number: { type: 'string', short: 'n', default: '10' },
    },
    allowPositionals: true,
  });
  const [screen, path = '.'] = positionals;
  if (!screen || positionals.length > 2) {
    io.err('Usage: dac log <Screen> [path] [-n N] [--json]');
    return 2;
  }
  const limit = Number(values.number);
  if (!Number.isInteger(limit) || limit < 1) {
    io.err('dac log: -n needs a positive integer.');
    return 2;
  }
  if (!existsSync(path) || !statSync(path).isDirectory()) {
    io.err(`dac log: ${path} is not a directory.`);
    return 2;
  }
  const entries = screenHistory(new Repo(path), screen, limit);
  io.out(
    values.json
      ? JSON.stringify({ screen, entries })
      : formatHistory(screen, entries),
  );
  return 0;
}
