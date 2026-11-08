import { existsSync, statSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { compile } from '@dac/compiler';
import {
  buildBundle,
  forecastFidelity,
  fidelityMarkdown,
} from '@dac/figma-plugin';
import { readProject } from './files.js';
import type { Io } from './index.js';

export function exportFigma(args: string[], io: Io): number {
  if (args[0] !== 'figma') {
    io.err('Usage: dac export figma [path] [-o file] [--json]');
    return 2;
  }
  const { values, positionals } = parseArgs({
    args: args.slice(1),
    options: {
      output: { type: 'string', short: 'o' },
      json: { type: 'boolean' },
    },
    allowPositionals: true,
  });
  if (positionals.length > 1) throw new Error('give at most one project path.');
  const root = positionals[0] ?? '.';
  if (!existsSync(root) || !statSync(root).isDirectory())
    throw new Error(`${root} is not a directory.`);
  const files = readProject(root);
  const result = compile(files);
  for (const d of result.diagnostics)
    io.err(
      `${d.file}:${d.line}:${d.column}: ${d.severity} ${d.code}: ${d.message}\n${d.frame}\n  Hint: ${d.hint}`,
    );
  if (!result.project || result.diagnostics.some((d) => d.severity === 'error'))
    return 1;
  const bundle = buildBundle(
    result.project,
    result.figmaMapping ?? { version: '1', components: {} },
  );
  const output = values.output ?? 'figma.bundle.json';
  writeFileSync(output, `${JSON.stringify(bundle, null, 2)}\n`);
  const report = forecastFidelity(bundle);
  io.out(
    values.json
      ? JSON.stringify({ ...report, output })
      : `Exported ${bundle.ir.screens.length} screens to ${output}.\n${fidelityMarkdown(report)}`,
  );
  return 0;
}
