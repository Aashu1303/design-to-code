import { existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

import { compile } from '@dac/compiler';
import type { CompileFile, CompileResult, Diagnostic, ir } from '@dac/compiler';
import { compare, GitError, Repo, screenHistory } from '@dac/history';
import type { Plugin } from 'vite';

import { readProject } from './files.js';

export const EVENT = 'dac:update';
export const READY = 'dac:ready';

export interface LiveState {
  // Last project that compiled without errors; kept while a save is broken.
  project?: ir.Project | undefined;
  diagnostics: Diagnostic[];
  stale: boolean;
  compiledAt: number;
}

function json(
  res: {
    statusCode?: number;
    setHeader: (name: string, value: string) => void;
    end: (body: string) => void;
  },
  value: unknown,
  status = 200,
) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(value));
}

function side(repo: Repo, revision: string | undefined) {
  return revision === 'WORKTREE'
    ? repo.workingTree()
    : revision === 'ROOT'
      ? repo.at(undefined)
      : repo.at(revision ? repo.resolve(revision) : undefined);
}

export function createSession(
  root: string,
  compileFiles: (files: CompileFile[]) => CompileResult = compile,
  read: (root: string) => CompileFile[] = readProject,
) {
  let project: ir.Project | undefined;
  return {
    recompile(): LiveState {
      const { project: next, diagnostics } = compileFiles(read(root));
      const failed = !next || diagnostics.some((d) => d.severity === 'error');
      if (!failed) project = next;
      return { project, diagnostics, stale: failed, compiledAt: Date.now() };
    },
  };
}

const source = /\.(dac|json)$/;
const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

export function isLocalRequest(
  headers?: Record<string, string | string[] | undefined>,
): boolean {
  if (!headers) return true;
  const host = Array.isArray(headers.host) ? headers.host[0] : headers.host;
  if (host && !localHost.test(host)) return false;
  if (headers['sec-fetch-site'] === 'cross-site') return false;
  const origin = Array.isArray(headers.origin)
    ? headers.origin[0]
    : headers.origin;
  if (origin) {
    try {
      if (!localHost.test(new URL(origin).host)) return false;
    } catch {
      return false;
    }
  }
  return true;
}

export function dacLive(root: string, debounce = 15): Plugin {
  const dir = resolve(root);
  const watched = ['ds', 'screens']
    .map((name) => join(dir, name))
    .filter(existsSync);
  const roots = watched.length > 0 ? watched : [dir];
  return {
    name: 'dac-live',
    configureServer(server) {
      const session = createSession(dir);
      let state = session.recompile();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const push = () => {
        state = session.recompile();
        server.ws.send(EVENT, state);
      };
      const onFile = (path: string) => {
        if (!source.test(path)) return;
        if (!roots.some((r) => path === r || path.startsWith(r + sep))) return;
        clearTimeout(timer);
        timer = setTimeout(push, debounce);
      };
      server.watcher.add(roots);
      for (const event of ['add', 'change', 'unlink'])
        server.watcher.on(event, onFile);
      server.ws.on(READY, (_data, client) => client.send(EVENT, state));
      server.middlewares?.use((req, res, next) => {
        if (!req.url?.startsWith('/__dac/')) return next();
        if (!isLocalRequest(req.headers))
          return json(res, { error: 'Forbidden.' }, 403);
        let repo: Repo;
        try {
          repo = new Repo(dir);
        } catch (error) {
          if (error instanceof GitError)
            return json(res, { available: false, message: error.message }, 404);
          throw error;
        }
        try {
          const url = new URL(req.url, 'http://localhost');
          if (url.pathname === '/__dac/history') {
            const screen = url.searchParams.get('screen');
            if (!screen) return json(res, { available: true, entries: [] });
            const parents = new Map(
              repo.commits().map((commit) => [commit.hash, commit.parent]),
            );
            return json(res, {
              available: true,
              entries: screenHistory(repo, screen, 50).map((entry) => ({
                ...entry,
                parent: parents.get(entry.hash),
              })),
            });
          }
          if (url.pathname === '/__dac/revision') {
            const revision = url.searchParams.get('rev') ?? 'HEAD';
            const result = side(repo, revision);
            return json(
              res,
              result.ok
                ? result.project
                : {
                    ...result,
                    error: result.diagnostics
                      .map((diagnostic) => diagnostic.message)
                      .join('\n'),
                  },
            );
          }
          if (url.pathname === '/__dac/diff') {
            const before = side(repo, url.searchParams.get('before') ?? 'HEAD');
            const after = side(
              repo,
              url.searchParams.get('after') ?? 'WORKTREE',
            );
            if (!before.ok || !after.ok)
              return json(res, {
                before,
                after,
                changes: [],
                text: '',
                error: [
                  ...(before.ok ? [] : before.diagnostics),
                  ...(after.ok ? [] : after.diagnostics),
                ]
                  .map((diagnostic) => diagnostic.message)
                  .join('\n'),
              });
            const result = compare(before.project, after.project);
            return json(res, {
              before: before.project,
              after: after.project,
              ...result,
            });
          }
          return next();
        } catch (error) {
          return json(
            res,
            { error: error instanceof Error ? error.message : String(error) },
            400,
          );
        }
      });
      server.httpServer?.on('close', () => clearTimeout(timer));
    },
  };
}
