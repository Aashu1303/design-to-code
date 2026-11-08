import type { SourceRange } from '../diagnostics.js';
import type { CompileFile } from '../lower/types.js';

export function range(
  file: CompileFile,
  start: number,
  end = start + 1,
): SourceRange {
  const position = (offset: number) => {
    const prefix = file.source.slice(0, offset);
    return {
      offset,
      line: prefix.split('\n').length,
      column: offset - prefix.lastIndexOf('\n'),
    };
  };
  return {
    file: file.path,
    start: position(start),
    end: position(Math.min(end, file.source.length)),
  };
}

// Scan validated JSON structurally, so repeated names and strings in metadata cannot steal declaration ranges.
export function keyRanges(file: CompileFile): Map<string, SourceRange> {
  const result = new Map<string, SourceRange>();
  const source = file.source;
  let cursor = 0;
  const skip = () => {
    while (/\s/.test(source[cursor] ?? '') && cursor < source.length) cursor++;
  };
  const string = () => {
    const start = cursor++;
    while (cursor < source.length) {
      if (source[cursor++] === '"') break;
      if (source[cursor - 1] === '\\') cursor++;
    }
    return {
      start,
      end: cursor,
      value: JSON.parse(source.slice(start, cursor)) as string,
    };
  };
  const value = (path: string[]) => {
    skip();
    if (source[cursor] === '{') {
      cursor++;
      skip();
      while (source[cursor] !== '}') {
        const key = string();
        const next = [...path, key.value];
        result.set(
          JSON.stringify(next),
          range(file, key.start + 1, key.end - 1),
        );
        skip();
        cursor++;
        value(next);
        skip();
        if (source[cursor] !== ',') break;
        cursor++;
        skip();
      }
      cursor++;
    } else if (source[cursor] === '[') {
      cursor++;
      skip();
      while (source[cursor] !== ']') {
        value(path);
        skip();
        if (source[cursor] !== ',') break;
        cursor++;
      }
      cursor++;
    } else if (source[cursor] === '"') string();
    else
      while (cursor < source.length && !/[\s,}\]]/.test(source[cursor]!))
        cursor++;
  };
  value([]);
  return result;
}

export function syntaxErrorOffset(source: string): number {
  let cursor = 0;
  const skip = () => {
    while (cursor < source.length && /\s/.test(source[cursor]!)) cursor++;
  };
  const fail = (): never => {
    throw cursor;
  };
  const quoted = () => {
    const match =
      // eslint-disable-next-line no-control-regex -- JSON strings forbid literal control characters.
      /^"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/.exec(
        source.slice(cursor),
      );
    if (!match) fail();
    cursor += match![0].length;
  };
  const value = () => {
    skip();
    if (source[cursor] === '"') {
      quoted();
      return;
    }
    if (source[cursor] === '{' || source[cursor] === '[') {
      const isObject = source[cursor++] === '{';
      const close = isObject ? '}' : ']';
      skip();
      if (source[cursor] === close) {
        cursor++;
        return;
      }
      while (cursor < source.length) {
        if (isObject) {
          if (source[cursor] !== '"') fail();
          quoted();
          skip();
          if (source[cursor++] !== ':') {
            cursor--;
            fail();
          }
        }
        value();
        skip();
        if (source[cursor] === close) {
          cursor++;
          return;
        }
        if (source[cursor++] !== ',') {
          cursor--;
          fail();
        }
        skip();
      }
      fail();
    }
    const match =
      /^(?:true|false|null|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)/.exec(
        source.slice(cursor),
      );
    if (!match) fail();
    cursor += match![0].length;
  };
  try {
    value();
    skip();
  } catch {
    /* cursor is the first unexpected token */
  }
  return Math.min(cursor, source.length);
}
