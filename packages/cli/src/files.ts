import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import type { CompileFile } from '@dac/compiler';

const skip = new Set(['node_modules', '.git']);

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return skip.has(entry.name) ? [] : walk(path);
    return /\.(dac|json)$/.test(entry.name) ? [path] : [];
  });
}

export function collect(root: string): string[] {
  const roots = ['ds', 'screens']
    .map((name) => join(root, name))
    .filter((path) => existsSync(path) && statSync(path).isDirectory());
  return (roots.length > 0 ? roots.flatMap(walk) : walk(root)).sort();
}

export function readProject(root: string): CompileFile[] {
  const cwd = process.cwd();
  return collect(root).map((path) => ({
    path: relative(cwd, path).split('\\').join('/'),
    source: readFileSync(path, 'utf8'),
  }));
}
