import { renderFrame } from '../diagnostics.js';
import type {
  Diagnostic,
  SourcePosition,
  SourceRange,
} from '../diagnostics.js';

export const keywords = [
  'use',
  'component',
  'screen',
  'profile',
  'extends',
  'props',
  'variant',
  'native',
  'children',
  'state',
  'on',
  'go',
  'as',
  'none',
  'true',
  'false',
] as const;

type Keyword = (typeof keywords)[number];
export type TokenKind =
  | 'UPPER'
  | 'LOWER'
  | 'PROFILE_NAME'
  | 'STRING'
  | 'NUMBER'
  | 'RATIO'
  | 'SIZE'
  | 'VERSION'
  | 'COMMENT'
  | 'NEWLINE'
  | 'INDENT'
  | 'DEDENT'
  | 'EOF'
  | Keyword
  | ':'
  | '.'
  | '='
  | '@'
  | '['
  | ']'
  | ','
  | '<'
  | '>';

export interface Token {
  kind: TokenKind;
  /** Exact source spelling, except NEWLINE is normalized to LF. */
  text: string;
  /** Decoded strings, normalized newlines, empty indentation markers; otherwise source spelling. */
  value: string;
  range: SourceRange;
}

export interface LexResult {
  tokens: Token[];
  diagnostics: Diagnostic[];
}

const lower = '[a-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*';
const identifier = new RegExp(
  `(?:${lower}/${lower}|${lower}|[A-Z][A-Za-z0-9]*)`,
  'y',
);
const numeric = /(?:\d+:\d+|\d+x\d+|-?\d+(?:\.\d+)?)/y;
const versionPattern = /\d+\.\d+(?:\.\d+)?/y;
const numericRun = /[-A-Za-z0-9.:/]+/y;
const reserved = new Set<string>(keywords);
const punctuation = new Set(': . = @ [ ] , < >'.split(' '));

export function lex(source: string, file: string): LexResult {
  const tokens: Token[] = [];
  const diagnostics: Diagnostic[] = [];
  const indents = [{ spaces: 0, recovering: false }];
  let offset = source.startsWith('\uFEFF') ? 1 : 0;
  let line = 1;
  let eof: SourcePosition = { line: 1, column: 1, offset };

  while (offset < source.length) {
    const lineStart = offset;
    const newline = source.indexOf('\n', offset);
    const physicalEnd = newline < 0 ? source.length : newline;
    const end =
      newline >= 0 && source[physicalEnd - 1] === '\r'
        ? physicalEnd - 1
        : physicalEnd;
    const text = source.slice(lineStart, end);
    // Cache each offset's code-point column once, including surrogate boundaries.
    const columns = new Uint32Array(end - lineStart + 1);
    let column = 1;
    for (let at = lineStart; at < end;) {
      const width = source.codePointAt(at)! > 0xffff ? 2 : 1;
      columns[at - lineStart] = column;
      if (width === 2) columns[at - lineStart + 1] = column;
      at += width;
      column++;
    }
    columns[end - lineStart] = column;
    const displayLine = text.replace(/\r$/, '').replaceAll('\t', '→');
    // Ranges count UTF-16 units (IR, LSP); diagnostics show code-point columns (errors.md).
    const position = (at: number): SourcePosition => ({
      line,
      column: at - lineStart + 1,
      offset: at,
    });
    const range = (start: number, finish: number): SourceRange => ({
      file,
      start: position(start),
      end: position(finish),
    });
    const emit = (
      kind: TokenKind,
      start: number,
      finish: number,
      value = source.slice(start, finish),
    ) => {
      tokens.push({
        kind,
        text: source.slice(start, finish),
        value,
        range: range(start, finish),
      });
    };
    const error = (
      code: string,
      start: number,
      finish: number,
      message: string,
      hint: string,
    ) => {
      const location = range(start, finish);
      const startColumn = columns[start - lineStart]!;
      const width = Math.max(1, columns[finish - lineStart]! - startColumn);
      diagnostics.push({
        file,
        line,
        column: startColumn,
        code,
        severity: 'error',
        message,
        hint,
        range: location,
        frame: renderFrame(displayLine, line, startColumn, width),
      });
    };
    let cursor = lineStart;
    while (cursor < end && (source[cursor] === ' ' || source[cursor] === '\t'))
      cursor++;
    const significant = cursor < end && source[cursor] !== '#';
    const spaces = source.slice(lineStart, cursor).replaceAll('\t', '').length;
    if (significant && !source.slice(lineStart, cursor).includes('\t')) {
      const previous = indents.at(-1)!;
      let enclosingIndex = indents.length - 1;
      while (enclosingIndex > 0 && spaces < indents[enclosingIndex]!.spaces)
        enclosingIndex--;
      const enclosing = indents[enclosingIndex]!;
      const dedenting = spaces < previous.spaces;
      const unmatched = dedenting && spaces !== enclosing.spaces;
      // An erroneous level may be corrected in place; do not diagnose its fallout.
      const resync =
        unmatched &&
        spaces % 2 === 0 &&
        indents[enclosingIndex + 1]!.recovering;
      const inheritedOdd =
        previous.recovering &&
        spaces % 2 === previous.spaces % 2 &&
        spaces >= previous.spaces &&
        spaces <= previous.spaces + 2;
      const jump = spaces > previous.spaces + 2;
      const invalid =
        !resync && !inheritedOdd && (spaces % 2 !== 0 || jump || unmatched);
      if (invalid) {
        const target = dedenting
          ? enclosing.spaces
          : Math.min(
              spaces - (spaces % 2),
              previous.spaces + 2 - (previous.spaces % 2),
            );
        const simpleOdd =
          !dedenting && spaces % 2 !== 0 && spaces - 1 <= previous.spaces + 2;
        error(
          'DAC001',
          lineStart,
          cursor,
          simpleOdd
            ? `This line starts with ${spaces} spaces; use 2 spaces for each level of nesting.`
            : dedenting
              ? `This line starts with ${spaces} ${spaces === 1 ? 'space' : 'spaces'}; dedent to the enclosing level of ${target} spaces.`
              : `This line starts with ${spaces} spaces; use ${target} spaces to indent one level deeper.`,
          simpleOdd
            ? 'Remove one leading space from this line.'
            : `Use ${target} leading spaces on this line.`,
        );
      }
      const keep = enclosingIndex + 1 + (resync ? 1 : 0);
      while (indents.length > keep) {
        indents.pop();
        emit('DEDENT', lineStart, lineStart, '');
      }
      if (resync) {
        indents.at(-1)!.spaces = spaces;
        indents.at(-1)!.recovering = false;
      } else if (spaces > indents.at(-1)!.spaces) {
        indents.push({ spaces, recovering: invalid || inheritedOdd });
        emit('INDENT', lineStart, cursor, '');
      }
    }
    cursor = lineStart;
    let brackets = 0;
    let versionAt = -1;
    while (cursor < end) {
      const start = cursor;
      const char = source[cursor]!;
      if (char === ' ') {
        cursor++;
        continue;
      }
      if (char === '\t') {
        error(
          'DAC002',
          cursor,
          cursor + 1,
          'This line contains a tab outside a quoted string or comment; replace the tab with spaces and use 2 spaces per level.',
          cursor < lineStart + text.search(/[^ \t]/)
            ? 'Replace the leading tab with two spaces.'
            : 'Replace the tab with spaces.',
        );
        cursor++;
        continue;
      }
      if (char === '#') {
        emit('COMMENT', cursor, end);
        cursor = end;
        break;
      }
      if (char === '"') {
        cursor++;
        let value = '';
        let closed = false;
        while (cursor < end) {
          const current = source[cursor]!;
          if (current === '"') {
            cursor++;
            closed = true;
            break;
          }
          if (current === '\\') {
            const escape = source[cursor + 1];
            if (escape === '"' || escape === '\\' || escape === 'n') {
              value += escape === 'n' ? '\n' : escape;
              cursor += 2;
            } else {
              error(
                'DAC035',
                cursor,
                Math.min(cursor + 2, end),
                'This string contains an unsupported escape; use only \\" , \\\\ or \\n escapes.',
                'Replace the escape with \\" , \\\\ or \\n.',
              );
              value += escape ?? '';
              cursor = Math.min(cursor + 2, end);
            }
          } else {
            const point = String.fromCodePoint(source.codePointAt(cursor)!);
            value += point;
            cursor += point.length;
          }
        }
        if (!closed)
          error(
            'DAC034',
            start,
            cursor,
            'This string is not closed; add a closing quote on the same line.',
            'Add a closing " before the end of this line.',
          );
        emit('STRING', start, cursor, value);
        continue;
      }
      if (
        /[0-9]/.test(char) ||
        (char === '-' && /[0-9]/.test(source[cursor + 1] ?? ''))
      ) {
        const version = cursor === versionAt;
        const pattern = version ? versionPattern : numeric;
        pattern.lastIndex = cursor;
        numericRun.lastIndex = cursor;
        const match = pattern.exec(source)?.[0];
        const candidate = numericRun.exec(source)![0];
        const malformed = !match || candidate.length !== match.length;
        if (malformed) {
          cursor += candidate.length;
          error(
            'DAC037',
            start,
            cursor,
            'This numeric literal is malformed; use a number, ratio, size or version in the documented format.',
            'Use forms such as -2.5, 16:9, 393x852 or @3.2.1 without internal spaces.',
          );
        } else {
          cursor += match.length;
          emit(
            version
              ? 'VERSION'
              : match.includes(':')
                ? 'RATIO'
                : match.includes('x')
                  ? 'SIZE'
                  : 'NUMBER',
            start,
            cursor,
          );
        }
        continue;
      }
      identifier.lastIndex = cursor;
      const name = identifier.exec(source)?.[0];
      if (name) {
        cursor += name.length;
        const kind = name.includes('/')
          ? 'PROFILE_NAME'
          : reserved.has(name)
            ? (name as Keyword)
            : /^[A-Z]/.test(name)
              ? 'UPPER'
              : 'LOWER';
        emit(kind, start, cursor);
        continue;
      }
      if (punctuation.has(char)) {
        if (char === '[') brackets++;
        if (char === ']') brackets = Math.max(0, brackets - 1);
        if (char === ',' && brackets === 0) {
          const following = source.slice(cursor + 1, end).trim();
          const count = spaces === 4 ? 'four' : String(spaces);
          error(
            'DAC015',
            cursor,
            cursor + 1,
            'A comma is only allowed inside [ ]; put each property on its own line.',
            following
              ? `Remove the comma and move ${following} to a new line with ${count} leading spaces.`
              : 'Remove the comma.',
          );
        }
        cursor++;
        emit(char as TokenKind, start, cursor);
        if (char === '@') versionAt = cursor;
        continue;
      }
      do {
        cursor += String.fromCodePoint(source.codePointAt(cursor)!).length;
      } while (
        cursor < end &&
        !/[A-Za-z0-9 \t"#]/.test(source[cursor]!) &&
        !punctuation.has(source[cursor]!) &&
        !(source[cursor] === '-' && /[0-9]/.test(source[cursor + 1] ?? ''))
      );
      const badText = source.slice(start, cursor);
      const single = [...badText].length === 1;
      error(
        'DAC036',
        start,
        cursor,
        `The ${single ? 'character' : 'characters'} ${JSON.stringify(badText)} ${single ? 'is' : 'are'} not allowed here; remove ${single ? 'it' : 'them'} or put text inside a quoted string.`,
        single
          ? 'Remove this character or place the text inside double quotes.'
          : 'Remove these characters or place the text inside double quotes.',
      );
    }
    const next = newline < 0 ? end : newline + 1;
    eof =
      newline < 0 ? position(end) : { line: line + 1, column: 1, offset: next };
    if (significant) {
      tokens.push({
        kind: 'NEWLINE',
        text: '\n',
        value: '\n',
        range: { file, start: position(end), end: eof },
      });
    }
    offset = next;
    line++;
  }
  while (indents.length > 1) {
    indents.pop();
    tokens.push({
      kind: 'DEDENT',
      text: '',
      value: '',
      range: { file, start: { ...eof }, end: { ...eof } },
    });
  }
  tokens.push({
    kind: 'EOF',
    text: '',
    value: '',
    range: { file, start: { ...eof }, end: { ...eof } },
  });
  return { tokens, diagnostics };
}
