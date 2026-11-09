import {
  existsSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
} from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

import { analyze } from './analysis.js';
import type { Catalog } from './catalog.js';
import type { Analysis, SourceFile, SourceFileCache } from './analysis.js';

const skip = new Set(['node_modules', '.git']);
const roots = ['ds', 'screens'];

const posix = (path: string) => path.split(sep).join('/');
const isDir = (path: string) =>
  existsSync(path) && statSync(path).isDirectory();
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

export const hasProjectDirs = (dir: string) =>
  roots.some((name) => isDir(join(dir, name)));

/** Nearest ancestor holding `ds/` or `screens/` that the file sits under. */
export function findRoot(file: string): string | undefined {
  for (let dir = dirname(file); ; dir = dirname(dir)) {
    const path = posix(relative(dir, file));
    if (
      roots.some((name) => path.startsWith(`${name}/`)) &&
      hasProjectDirs(dir)
    )
      return dir;
    if (dirname(dir) === dir) return undefined;
  }
}

/** One compilation unit: files on disk plus open-document text, which wins. */
export class Project {
  private disk = new Map<string, string>();
  private open = new Map<string, string>();
  private cache: Analysis | undefined;
  private parsed: SourceFileCache = new Map();
  private catalog: Catalog | undefined;

  constructor(readonly root: string) {
    this.reload();
  }

  reload(): void {
    this.disk.clear();
    let realRoot: string;
    try {
      realRoot = realpathSync(this.root);
    } catch {
      this.cache = undefined;
      return;
    }
    for (const name of roots) {
      const dir = join(this.root, name);
      if (!isDir(dir) || !within(realRoot, dir)) continue;
      for (const path of walk(dir, realRoot)) {
        try {
          this.disk.set(
            posix(relative(this.root, path)),
            readFileSync(path, 'utf8'),
          );
        } catch {
          /* removed between listing and reading */
        }
      }
    }
    this.cache = undefined;
  }

  relative(absolute: string): string {
    return posix(relative(this.root, absolute));
  }

  owns(absolute: string): boolean {
    const path = this.relative(absolute);
    return roots.some((name) => path.startsWith(`${name}/`));
  }

  setOpen(absolute: string, text: string): void {
    this.open.set(this.relative(absolute), text);
    this.cache = undefined;
  }

  closeDocument(absolute: string): void {
    const path = this.relative(absolute);
    this.open.delete(path);
    const onDisk = join(this.root, path);
    try {
      const realRoot = realpathSync(this.root);
      if (within(realRoot, onDisk))
        this.disk.set(path, readFileSync(onDisk, 'utf8'));
      else this.disk.delete(path);
    } catch {
      this.disk.delete(path);
    }
    this.cache = undefined;
  }

  get analysis(): Analysis {
    this.cache ??= analyze(
      this.root,
      this.sources(),
      this.parsed,
      this.catalog,
    );
    this.catalog = this.cache.catalog;
    return this.cache;
  }

  private sources(): SourceFile[] {
    const texts = new Map([...this.disk, ...this.open]);
    return [...texts].map(([path, text]) => ({ path, text }));
  }
}

/** A `.dac` file outside any project: compiled alone, its directory as root. */
export class Loose extends Project {
  constructor(
    readonly file: string,
    text: string,
  ) {
    super(dirname(file));
    this.setOpen(file, text);
  }
  override reload(): void {}
  override owns(absolute: string): boolean {
    return absolute === this.file;
  }
}
