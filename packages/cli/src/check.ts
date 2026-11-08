import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';

import { compile } from '@dac/compiler';
import type { CompileFile, Diagnostic } from '@dac/compiler';

import type { Io } from './index.js';

const skip = new Set(['node_modules', '.git']);

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return skip.has(entry.name) ? [] : walk(path);
    return /\.(dac|json)$/.test(entry.name) ? [path] : [];
  });
}

function collect(root: string): string[] {
  const roots = ['ds', 'screens']
    .map((name) => join(root, name))
    .filter((path) => existsSync(path) && statSync(path).isDirectory());
  return (roots.length > 0 ? roots.flatMap(walk) : walk(root)).sort();
}

function render(d: Diagnostic): string {
  const { file, line, column, severity, code, message, frame, hint } = d;
  return `${file}:${line}:${column}: ${severity} ${code}: ${message}\n${frame}\n  Hint: ${hint}`;
}

export function check(
  args: string[],
  io: Io,
  compileFiles: (files: CompileFile[]) => {
    diagnostics: Diagnostic[];
  } = compile,
): number {
  const { values, positionals } = parseArgs({
    args,
    options: { json: { type: 'boolean' } },
    allowPositionals: true,
  });
  if (positionals.length > 1) {
    io.err('dac check: give at most one path.');
    return 2;
  }
  const root = positionals[0] ?? '.';
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    io.err(`dac check: ${root} is not a directory.`);
    return 2;
  }
  const cwd = process.cwd();
  const files = collect(root).map((path) => ({
    path: relative(cwd, path).split('\\').join('/'),
    source: readFileSync(path, 'utf8'),
  }));
  const { diagnostics } = compileFiles(files);
  const errors = diagnostics.filter((d) => d.severity === 'error').length;
  const warnings = diagnostics.length - errors;
  if (values.json) {
    io.out(
      JSON.stringify({
        diagnostics: diagnostics.map(
          ({ file, range, code, severity, message, hint }) => ({
            file,
            range,
            code,
            severity,
            message,
            hint,
          }),
        ),
        summary: { errors, warnings, files: files.length },
      }),
    );
  } else {
    for (const d of diagnostics) io.out(render(d));
    io.out(
      `${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'} in ${files.length} file${files.length === 1 ? '' : 's'}.`,
    );
  }
  return errors > 0 ? 1 : 0;
}
