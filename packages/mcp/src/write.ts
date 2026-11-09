import { createHash, randomUUID } from 'node:crypto';
import {
  existsSync,
  readdirSync,
  statSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { format } from '@dac/compiler';
import type { Diagnostic } from '@dac/compiler';

import { diagnosticsJson } from './describe.js';
import { projectPath } from './project.js';
import type { Snapshot, Workspace } from './project.js';

export const hashOf = (source: string) =>
  createHash('sha256').update(source).digest('hex');

export type WriteResult =
  | { ok: true; file: string; source: string; hash: string; summary: string }
  | {
      ok: false;
      error: string;
      diagnostics?: ReturnType<typeof diagnosticsJson>;
    };

const reject = (error: string, extra: Partial<WriteResult> = {}): WriteResult =>
  ({ ok: false, error, ...extra }) as WriteResult;

const errorsOf = (diagnostics: Diagnostic[]) =>
  diagnostics.filter((d) => d.severity === 'error');

function screensByName(snapshot: Snapshot) {
  const screens = snapshot.result.project?.screens ?? [];
  return new Map(screens.map((s) => [s.name, JSON.stringify(s)]));
}

function summarize(before: Snapshot, after: Snapshot, file: string) {
  const old = screensByName(before);
  const next = screensByName(after);
  const base = (name: string) => name.split('.')[0]!;
  const names = (pick: (n: string) => boolean, from: Map<string, string>) => [
    ...new Set([...from.keys()].filter(pick).map(base)),
  ];
  const added = names((n) => !old.has(n.split('.')[0]!), next);
  const removed = names((n) => !next.has(n.split('.')[0]!), old);
  const changed = names(
    (n) => old.get(n) !== next.get(n),
    new Map([...old, ...next]),
  ).filter((n) => !added.includes(n) && !removed.includes(n));
  const parts = [
    ...added.map((n) => `added ${n}`),
    ...changed.map((n) => `changed ${n}`),
    ...removed.map((n) => `removed ${n}`),
  ];
  return `Saved ${file}: ${parts.length > 0 ? parts.join(', ') : 'no screen changes'}.`;
}

/** First existing path segment (project-relative) that is a symlink, so writes never land where the compiler's file walk won't look. */
function symlinkIn(root: string, path: string): string | undefined {
  const parts = path.split('/');
  for (let i = 1; i <= parts.length; i++) {
    const sub = parts.slice(0, i).join('/');
    try {
      if (lstatSync(join(root, sub)).isSymbolicLink()) return sub;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

const tempName = /^\..+\.dac-tmp-[0-9a-f-]{36}$/;

/** Temp files left by a killed server; the age floor keeps a concurrent writer's file safe. */
function removeStaleTemps(dir: string) {
  for (const name of readdirSync(dir)) {
    if (!tempName.test(name)) continue;
    try {
      if (Date.now() - statSync(join(dir, name)).mtimeMs > 60_000)
        rmSync(join(dir, name), { force: true });
    } catch {
      /* gone already */
    }
  }
}

/** Validates the whole project with `proposed` as `file`, then saves it formatted and atomically; any error leaves disk untouched. */
export function saveSource(
  workspace: Workspace,
  file: string,
  proposed: string,
  expectedHash?: string,
): WriteResult {
  const path = projectPath(workspace.root, file);
  if (!path || !/^(screens|ds)\/.+\.dac$/.test(path))
    return reject(
      `${file} must be a .dac file under screens/ or ds/ inside the project.`,
    );
  const abs = join(workspace.root, path);
  const link = symlinkIn(workspace.root, path);
  if (link)
    return reject(`${link} is a symbolic link; refusing to write through it.`);

  const current = existsSync(abs) ? readFileSync(abs, 'utf8') : undefined;
  if (
    expectedHash !== undefined &&
    expectedHash !== (current === undefined ? undefined : hashOf(current))
  )
    return reject(
      `${path} changed since you read it (expectedHash does not match). Read it again and redo the edit.`,
    );

  const before = workspace.load();
  const trial = workspace.with({ path, source: proposed });
  const formatted = format(proposed, path);
  const parseErrors = errorsOf(formatted.diagnostics);
  const errors = errorsOf(trial.result.diagnostics);
  if (errors.length > 0 || parseErrors.length > 0)
    return reject('Not saved: the project would not compile.', {
      diagnostics: diagnosticsJson(
        errors.length > 0 ? trial.result.diagnostics : formatted.diagnostics,
        trial.files.length,
      ),
    });

  const source = formatted.text;
  const final = workspace.with({ path, source });
  if (errorsOf(final.result.diagnostics).length > 0)
    return reject('Not saved: the formatted source would not compile.', {
      diagnostics: diagnosticsJson(
        final.result.diagnostics,
        final.files.length,
      ),
    });

  mkdirSync(dirname(abs), { recursive: true });
  removeStaleTemps(dirname(abs));
  const tmp = join(dirname(abs), `.${basename(abs)}-tmp-${randomUUID()}`);
  try {
    writeFileSync(tmp, source);
    renameSync(tmp, abs);
  } catch (error) {
    rmSync(tmp, { force: true });
    return reject(`Not saved: ${String(error)}`);
  }
  return {
    ok: true,
    file: path,
    source,
    hash: hashOf(source),
    summary: summarize(before, final, path),
  };
}

/** Replaces `oldText` with `newText` in an existing file; `oldText` must occur exactly once. */
export function applyEdit(
  workspace: Workspace,
  file: string,
  oldText: string,
  newText: string,
  expectedHash?: string,
): WriteResult {
  const path = projectPath(workspace.root, file);
  const abs = path && join(workspace.root, path);
  if (!path || !abs || !existsSync(abs))
    return reject(`${file} is not an existing .dac file in the project.`);
  const link = symlinkIn(workspace.root, path);
  if (link)
    return reject(`${link} is a symbolic link; refusing to write through it.`);
  if (oldText === '') return reject('oldText must not be empty.');
  const current = readFileSync(abs, 'utf8');
  const count = current.split(oldText).length - 1;
  if (count !== 1)
    return reject(
      count === 0
        ? `oldText not found in ${path}. It must match exactly, including indentation.`
        : `oldText occurs ${count} times in ${path}; add surrounding lines so it matches once.`,
    );
  return saveSource(
    workspace,
    file,
    current.replace(oldText, () => newText),
    expectedHash,
  );
}
