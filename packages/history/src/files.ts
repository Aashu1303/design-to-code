import { existsSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';

const skip = new Set(['node_modules', '.git']);

const within = (realRoot: string, path: string) => {
  try {
    const real = realpathSync(path);
    return real === realRoot || real.startsWith(realRoot + sep);
  } catch {
    return false;
  }
};

function walk(dir: string, realRoot: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isSymbolicLink()) return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory())
      return skip.has(entry.name) || !within(realRoot, path)
        ? []
        : walk(path, realRoot);
    return /\.(dac|json)$/.test(entry.name) && within(realRoot, path)
      ? [path]
      : [];
  });
}

export function collect(root: string): string[] {
  const realRoot = realpathSync(root);
  const roots = ['ds', 'screens']
    .map((name) => join(root, name))
    .filter(
      (path) =>
        existsSync(path) &&
        statSync(path).isDirectory() &&
        within(realRoot, path),
    );
  return (
    roots.length > 0
      ? roots.flatMap((dir) => walk(dir, realRoot))
      : walk(root, realRoot)
  ).sort();
}
