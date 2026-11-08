import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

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
