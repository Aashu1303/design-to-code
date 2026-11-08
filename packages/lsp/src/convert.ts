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
/** Undefined for anything that is not a local file (untitled buffers, remote schemes). */
export function toPath(uri: string): string | undefined {
  if (!uri.startsWith('file:')) return undefined;
  try {
    return fileURLToPath(uri);
  } catch {
    return undefined;
  }
}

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
