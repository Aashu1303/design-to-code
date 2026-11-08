import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';

import { compile, diffProjects, formatDiffText } from '@dac/compiler';
import type { Change, CompileFile, Diagnostic, ir } from '@dac/compiler';

import { collect } from './files.js';

export class GitError extends Error {}

/** One side of a comparison: a compiled project, or why it didn't compile. */
export type Side =
  { ok: true; project: ir.Project } | { ok: false; diagnostics: Diagnostic[] };

export interface HistoryEntry {
  hash: string;
  short: string;
  date: string;
  author: string;
  subject: string;
  /** False when this commit or its parent doesn't compile, so no design diff exists. */
  compiles: boolean;
  changes: number;
  summary: string[];
}

const gitEnv = Object.fromEntries(
  Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')),
);

function git(cwd: string, args: string[], input?: Buffer | string): Buffer {
  try {
    return execFileSync('git', args, {
      cwd,
      env: gitEnv,
      input,
      maxBuffer: 1 << 28,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  } catch (e) {
    const { stderr, code } = e as { stderr?: Buffer; code?: string };
    if (code === 'ENOENT') throw new GitError('git is not installed.');
    throw new GitError(
      (stderr?.toString().trim() || String(e)).replace(/^fatal: /, ''),
    );
  }
}
const text = (cwd: string, args: string[]) => git(cwd, args).toString().trim();

const isSource = (path: string) => /\.(dac|json)$/.test(path);

/** Same file set as `collect`: ds/ + screens/ when present, otherwise every source file. */
function select(paths: string[]): string[] {
  const scoped = paths.filter((p) => /^(ds|screens)\//.test(p));
  const hasScoped = paths.some((p) => /^(ds|screens)\//.test(p));
  return (hasScoped ? scoped : paths)
    .filter((p) => isSource(p) && !/(^|\/)(node_modules|\.git)\//.test(p))
    .sort();
}

const empty: ir.Project = compile([]).project!;

function compileSide(files: CompileFile[]): Side {
  if (files.length === 0) return { ok: true, project: empty };
  const { project, diagnostics } = compile(files);
  return !project || diagnostics.some((d) => d.severity === 'error')
    ? { ok: false, diagnostics }
    : { ok: true, project };
}

/** Reads project revisions straight from the git object store; the working tree is never touched. */
export class Repo {
  private blobs = new Map<string, string>();
  private sides = new Map<string, Side>();

  /** `dir` is the project folder; it may be any subfolder of the repository. */
  constructor(readonly dir: string) {
    try {
      this.prefix = text(dir, ['rev-parse', '--show-prefix']).replace(
        /\/$/,
        '',
      );
    } catch {
      throw new GitError(`${dir} is not inside a git repository.`);
    }
  }
  readonly prefix: string;

  /** Full commit hash for a revision name. */
  resolve(rev: string): string {
    if (rev.startsWith('-')) throw new GitError(`bad revision '${rev}'.`);
    try {
      return text(this.dir, [
        'rev-parse',
        '--verify',
        '--quiet',
        `${rev}^{commit}`,
      ]);
    } catch {
      throw new GitError(`unknown revision '${rev}'.`);
    }
  }

  private tree(commit: string): string {
    try {
      return text(this.dir, [
        'rev-parse',
        '--verify',
        '--quiet',
        this.prefix ? `${commit}:${this.prefix}` : `${commit}^{tree}`,
      ]);
    } catch {
      return ''; // the project folder doesn't exist at this revision
    }
  }

  /** Compiles the project as of `commit` (undefined: no commit, an empty project). Cached by tree hash. */
  at(commit: string | undefined): Side {
    const tree = commit ? this.tree(commit) : '';
    if (!tree) return { ok: true, project: empty };
    const cached = this.sides.get(tree);
    if (cached) return cached;
    const side = compileSide(this.files(tree));
    this.sides.set(tree, side);
    return side;
  }

  private files(tree: string): CompileFile[] {
    const entries = new Map<string, string>();
    for (const line of git(this.dir, [
      'ls-tree',
      '-r',
      '-z',
      '--full-tree',
      tree,
    ])
      .toString()
      .split('\0')) {
      const m = /^(\d+) blob ([0-9a-f]+)\t(.*)$/s.exec(line);
      if (m && m[1] !== '120000') entries.set(m[3]!, m[2]!);
    }
    const paths = select([...entries.keys()]);
    this.load(paths.map((p) => entries.get(p)!));
    return paths.map((path) => ({
      path,
      source: this.blobs.get(entries.get(path)!)!,
    }));
  }

  private load(hashes: string[]) {
    const need = [...new Set(hashes)].filter((h) => !this.blobs.has(h));
    if (need.length === 0) return;
    const out = git(this.dir, ['cat-file', '--batch'], need.join('\n') + '\n');
    let at = 0;
    for (const hash of need) {
      const eol = out.indexOf('\n', at);
      const size = Number(out.subarray(at, eol).toString().split(' ')[2]);
      this.blobs.set(
        hash,
        out.subarray(eol + 1, eol + 1 + size).toString('utf8'),
      );
      at = eol + 1 + size + 1;
    }
  }

  /** The project folder as it is on disk now (uncommitted and untracked files included). */
  workingTree(): Side {
    return compileSide(
      collect(this.dir).map((path) => ({
        path: relative(this.dir, path).split('\\').join('/'),
        source: readFileSync(path, 'utf8'),
      })),
    );
  }

  /** Commits that touched the project folder, newest first, with their first parent. */
  commits(): { hash: string; parent: string | undefined; meta: string[] }[] {
    const sep = '\x1f';
    const out = text(this.dir, [
      'log',
      '-z',
      `--format=%H${sep}%P${sep}%h${sep}%as${sep}%an${sep}%s`,
      '--',
      '.',
    ]);
    return out
      .split('\0')
      .filter(Boolean)
      .map((record) => {
        const [hash, parents, ...meta] = record.split(sep);
        return {
          hash: hash!,
          parent: parents?.split(' ')[0] || undefined,
          meta,
        };
      });
  }
}

export interface DiffResult {
  changes: Change[];
  text: string;
}

export function compare(before: ir.Project, after: ir.Project): DiffResult {
  const changes = diffProjects(before, after);
  return { changes, text: formatDiffText(changes) };
}

/** Commits that changed `screen`, judged by the semantic diff against the first parent. */
export function screenHistory(
  repo: Repo,
  screen: string,
  limit: number,
): HistoryEntry[] {
  const entries: HistoryEntry[] = [];
  for (const { hash, parent, meta } of repo.commits()) {
    if (entries.length >= limit) break;
    const [short, date, author, ...subject] = meta;
    const entry = {
      hash,
      short: short!,
      date: date!,
      author: author!,
      subject: subject.join('\x1f'),
    };
    const before = repo.at(parent),
      after = repo.at(hash);
    if (!before.ok || !after.ok) {
      // Can't diff, but the commit is relevant if the screen exists on the side that compiles.
      const known = [before, after].some(
        (s) => s.ok && s.project.screens.some((x) => x.name === screen),
      );
      if (known)
        entries.push({
          ...entry,
          compiles: false,
          changes: 0,
          summary: [
            `${after.ok ? 'parent' : 'this revision'} does not compile; no design diff`,
          ],
        });
      continue;
    }
    const prefix = `${screen}: `;
    const lines = formatDiffText(
      diffProjects(before.project, after.project).filter(
        (c) => c.screen === screen,
      ),
    )
      .split('\n')
      .filter((l) => l.startsWith(prefix))
      .map((l) => l.slice(prefix.length));
    if (lines.length === 0) continue;
    entries.push({
      ...entry,
      compiles: true,
      changes: lines.length,
      summary:
        lines.length <= 3
          ? lines
          : [...lines.slice(0, 2), `+${lines.length - 2} more changes`],
    });
  }
  return entries;
}

export function formatHistory(screen: string, entries: HistoryEntry[]): string {
  if (entries.length === 0) return `No commits changed ${screen}.`;
  return entries
    .map((e) =>
      [
        `${e.short} ${e.date} ${e.author}  ${e.subject}`,
        ...e.summary.map((l) => `    ${l}`),
      ].join('\n'),
    )
    .join('\n');
}
