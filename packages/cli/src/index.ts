import { globSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { format } from '@dac/compiler';

import { exportFigma } from './export.js';

import { check } from './check.js';
import { diff } from './diff.js';
import { log } from './log.js';
import { preview } from './preview.js';

export interface Io {
  out: (line: string) => void;
  err: (line: string) => void;
}

const usage = `Usage: dac <command> [options]

Commands:
  export figma [path] [-o file]   Write a Figma plugin bundle
  check [--json] [path]            Compile a project and report diagnostics (exit 1 on errors)
  preview [--port n] [path]        Live preview with hot reload (watches ds/ and screens/)
  diff [<a> [<b>]] [--json] [path] Semantic diff: working tree vs HEAD, or two git revisions
  log <Screen> [path] [-n N]       Commits that changed a screen, with design summaries
  fmt [--check] <paths|globs>...   Format .dac files (--check lists unformatted files and exits 1)
`;

function expand(patterns: string[]): string[] {
  const files = new Set<string>();
  for (const p of patterns) {
    let isDir = false;
    try {
      isDir = statSync(p).isDirectory();
    } catch {
      /* not a path: treat as glob */
    }
    const matches = isDir ? globSync(join(p, '**/*.dac')) : globSync(p);
    for (const m of matches) if (statSync(m).isFile()) files.add(m);
  }
  return [...files].sort();
}

function fmt(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    options: { check: { type: 'boolean' } },
    allowPositionals: true,
  });
  if (positionals.length === 0) {
    io.err('dac fmt: give at least one path or glob.');
    return 2;
  }
  const files = expand(positionals);
  if (files.length === 0) {
    io.err('dac fmt: no files matched.');
    return 2;
  }
  const unformatted: string[] = [];
  let failed = false;
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    const result = format(source, file);
    if (result.diagnostics.length > 0) {
      failed = true;
      for (const d of result.diagnostics)
        io.err(`${file}:${d.line}:${d.column} ${d.code} ${d.message}`);
      continue;
    }
    if (result.text === source) continue;
    unformatted.push(file);
    if (!values.check) writeFileSync(file, result.text);
  }
  for (const file of unformatted)
    io.out(values.check ? file : `formatted ${file}`);
  return failed || (values.check && unformatted.length > 0) ? 1 : 0;
}

const commands: Record<string, (args: string[], io: Io) => number> = {
  check,
  diff,
  log,
  export: exportFigma,
  fmt,
  preview,
};

export function run(argv: string[], io: Io): number {
  const [command, ...rest] = argv;
  const handler = command ? commands[command] : undefined;
  if (!handler) {
    io.err(usage);
    return command ? 2 : 0;
  }
  try {
    return handler(rest, io);
  } catch (e) {
    io.err(`dac ${command}: ${e instanceof Error ? e.message : String(e)}`);
    return 2;
  }
}
