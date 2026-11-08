import { readFileSync } from 'node:fs';
import { relative } from 'node:path';

import type { CompileFile } from '@dac/compiler';
import { collect } from '@dac/history/files';

export function readProject(root: string): CompileFile[] {
  const cwd = process.cwd();
  return collect(root).map((path) => ({
    path: relative(cwd, path).split('\\').join('/'),
    source: readFileSync(path, 'utf8'),
  }));
}

export { collect };
