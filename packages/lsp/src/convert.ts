import { pathToFileURL, fileURLToPath } from 'node:url';

import type { SourcePosition, SourceRange } from '@dac/compiler';
import type { Position, Range } from 'vscode-languageserver';

const toPosition = (p: SourcePosition): Position => ({
  line: p.line - 1,
  character: p.column - 1,
});

export const toRange = (r: SourceRange): Range => ({
  start: toPosition(r.start),
  end: toPosition(r.end),
});

export const toUri = (path: string): string => pathToFileURL(path).href;
export const toPath = (uri: string): string => fileURLToPath(uri);

/** Inclusive of the end so a cursor right after a name still hits it. */
export function covers(r: SourceRange, p: Position): boolean {
  const line = p.line + 1;
  const column = p.character + 1;
  return (
    r.start.line === line &&
    r.end.line === line &&
    r.start.column <= column &&
    column <= r.end.column
  );
}
