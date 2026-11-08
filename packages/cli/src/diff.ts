import { existsSync, statSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { formatDiffJson } from '@dac/compiler';
import type { Diagnostic } from '@dac/compiler';

import { Repo, compare } from '@dac/history';
import type { Io } from './index.js';

const isDir = (p: string) => existsSync(p) && statSync(p).isDirectory();

export function render(d: Diagnostic): string {
  const { file, line, column, severity, code, message, frame, hint } = d;
  return `${file}:${line}:${column}: ${severity} ${code}: ${message}\n${frame}\n  Hint: ${hint}`;
}

export function diff(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    options: { json: { type: 'boolean' } },
    allowPositionals: true,
  });
  // dac diff [path] | dac diff <rev> | dac diff <a> <b> [path]
  let revs: string[] = [];
  let path = '.';
  if (positionals.length > 3) {
    io.err('dac diff: too many arguments.');
    return 2;
  }
  const [first, second, third] = positionals;
  if (positionals.length === 1) {
    if (isDir(first!)) path = first!;
    else revs = [first!];
  } else if (positionals.length === 2 && isDir(second!)) {
    revs = [first!];
    path = second!;
  } else if (positionals.length >= 2) {
    revs = [first!, second!];
    if (third) path = third;
  }
  if (!isDir(path)) {
    io.err(`dac diff: ${path} is not a directory.`);
    return 2;
  }
  const repo = new Repo(path);
  const [a, b] = revs;
  const beforeRev = repo.resolve(a ?? 'HEAD');
  const afterRev = b ? repo.resolve(b) : undefined;
  const beforeSide = repo.at(beforeRev);
  const afterSide = afterRev ? repo.at(afterRev) : repo.workingTree();
  for (const [name, side] of [
    [a ?? 'HEAD', beforeSide],
    [b ?? 'working tree', afterSide],
  ] as const) {
    if (side.ok) continue;
    io.err(`dac diff: ${name} does not compile.`);
    for (const d of side.diagnostics) io.err(render(d));
  }
  if (!beforeSide.ok || !afterSide.ok) return 1;
  const { changes, text } = compare(beforeSide.project, afterSide.project);
  if (values.json) {
    const output = JSON.parse(formatDiffJson(changes)) as object;
    io.out(
      JSON.stringify({
        ...output,
        revisions: { before: beforeRev, after: afterRev ?? null },
      }),
    );
  } else io.out(text || 'No design changes.');
  return 0;
}
