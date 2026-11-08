import { closestName } from '../metadata/index.js';
import {
  renderFrame,
  type Diagnostic,
  type SourceRange,
} from '../diagnostics.js';
import type { CompileFile } from './types.js';

export function diagnostic(
  file: CompileFile,
  range: SourceRange,
  code: string,
  message: string,
  hint: string,
  candidates: Iterable<string> = [],
): Diagnostic {
  const replacement = closestName(
    file.source.slice(range.start.offset, range.end.offset),
    candidates,
  );
  const lines = file.source.split('\n');
  const sourceLine = (lines[range.start.line - 1] ?? '').replace(/\r$/, '');
  const column = [...sourceLine.slice(0, range.start.column - 1)].length + 1;
  const end =
    range.end.line === range.start.line
      ? range.end.column
      : range.start.column + 1;
  const width = Math.max(
    1,
    [...sourceLine.slice(range.start.column - 1, end - 1)].length,
  );
  return {
    file: file.path,
    line: range.start.line,
    column,
    code,
    severity: 'error',
    message,
    hint: replacement ? `Did you mean \`${replacement}\`?` : hint,
    ...(replacement ? { suggestion: { replacement, range } } : {}),
    frame: renderFrame(
      sourceLine.replaceAll('\t', '→'),
      range.start.line,
      column,
      width,
    ),
    range,
  };
}
