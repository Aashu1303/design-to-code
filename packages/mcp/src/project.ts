import {
  existsSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { compile } from '@dac/compiler';
import type { CompileFile, CompileResult } from '@dac/compiler';

const skip = new Set(['node_modules', '.git']);
const isDir = (path: string) =>
  existsSync(path) && statSync(path).isDirectory();

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return skip.has(entry.name) ? [] : walk(path);
    return /\.(dac|json)$/.test(entry.name) ? [path] : [];
  });
}

const within = (realRoot: string, real: string) =>
  real === realRoot || real.startsWith(realRoot + sep);

/** Canonical path of `path`, or of its deepest existing ancestor when it doesn't exist yet. */
function canonical(path: string): string {
  for (let p = path; ; p = dirname(p)) {
    try {
      return realpathSync(p);
    } catch {
      if (dirname(p) === p) return p;
    }
  }
}

/** Same file set as `dac check`, with paths relative to the project root. */
export function readProject(root: string): CompileFile[] {
  const realRoot = realpathSync(root);
  const inside = (path: string) => within(realRoot, canonical(path));
  const dirs = ['ds', 'screens']
    .map((n) => join(root, n))
    .filter((d) => isDir(d) && inside(d));
  return (dirs.length > 0 ? dirs.flatMap(walk) : walk(root))
    .filter((p) => inside(p) && existsSync(p))
    .sort()
    .map((path) => ({
      path: relative(root, path).split('\\').join('/'),
      source: readFileSync(path, 'utf8'),
    }));
}

/** Project-relative POSIX path, or undefined when it escapes the root or isn't a source file. */
export function projectPath(root: string, input: string): string | undefined {
  if (isAbsolute(input) || !/\.(dac|json)$/.test(input)) return undefined;
  const path = relative(root, resolve(root, input)).split('\\').join('/');
  if (path === '' || path.startsWith('..')) return undefined;
  return within(realpathSync(root), canonical(resolve(root, input)))
    ? path
    : undefined;
}

export interface Snapshot {
  files: CompileFile[];
  result: CompileResult;
}

export class Workspace {
  private last: { key: string; snapshot: Snapshot } | undefined;

  constructor(readonly root: string) {}

  /** Recompiles from disk per call; identical sources reuse the last result. */
  load(): Snapshot {
    return this.compileFiles(readProject(this.root));
  }

  /** Compiles the project with one file replaced or added, without writing it. */
  with(file: CompileFile): Snapshot {
    const files = readProject(this.root).filter((f) => f.path !== file.path);
    return this.compileFiles([...files, file]);
  }

  private compileFiles(files: CompileFile[]): Snapshot {
    const key = JSON.stringify(files);
    if (this.last?.key === key) return this.last.snapshot;
    const snapshot = { files, result: compile(files) };
    this.last = { key, snapshot };
    return snapshot;
  }
}
