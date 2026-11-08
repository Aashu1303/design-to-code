import { existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

import { compile } from '@dac/compiler';
import type { CompileFile, CompileResult, Diagnostic, ir } from '@dac/compiler';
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
      server.httpServer?.on('close', () => clearTimeout(timer));
    },
  };
}
