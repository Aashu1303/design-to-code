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
  `^(?:${lower}/${lower}|${lower}|[A-Z][A-Za-z0-9]*)`,
);
const reserved = new Set<string>(keywords);
const punctuation = new Set(': . = @ [ ] , < >'.split(' '));

export function lex(source: string, file: string): LexResult {
  const tokens: Token[] = [];
  const diagnostics: Diagnostic[] = [];
  const indents = [0];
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
    const position = (at: number): SourcePosition => ({
      line,
      column: Array.from(source.slice(lineStart, at)).length + 1,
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
      const width = Math.max(1, location.end.column - location.start.column);
      diagnostics.push({
        file,
        line,
        column: location.start.column,
        code,
        severity: 'error',
        message,
        hint,
        range: location,
        frame: `  ${line} | ${text.replaceAll('\t', '→')}\n${' '.repeat(String(line).length + 3)}| ${' '.repeat(location.start.column - 1)}^${'~'.repeat(width - 1)}`,
      });
    };
    let cursor = lineStart;
    while (cursor < end && (source[cursor] === ' ' || source[cursor] === '\t'))
      cursor++;
    const significant = cursor < end && source[cursor] !== '#';
    const spaces = source.slice(lineStart, cursor).replaceAll('\t', '').length;
    if (significant && !source.slice(lineStart, cursor).includes('\t')) {
      const previous = indents[indents.length - 1]!;
      if (
        spaces % 2 !== 0 ||
        spaces > previous + 2 ||
        (spaces < previous && !indents.includes(spaces))
      ) {
        const odd = spaces % 2 !== 0;
        error(
          'DAC001',
          lineStart,
          cursor,
          odd
            ? `This line starts with ${spaces} spaces; use 2 spaces for each level of nesting.`
            : spaces > previous
              ? `This line starts with ${spaces} spaces; indent at most one level deeper than the previous significant line.`
              : `This line starts with ${spaces} spaces; dedent to an enclosing indentation level.`,
          odd
            ? 'Remove one leading space from this line.'
            : spaces > previous
              ? `Use ${previous + 2} leading spaces on this line.`
              : `Use ${indents.filter((indent) => indent < spaces).at(-1) ?? 0} leading spaces on this line.`,
        );
      }
      // Retain the actual indentation after errors so later lines can recover.
      while (indents.length > 1 && spaces < indents[indents.length - 1]!) {
        indents.pop();
        emit('DEDENT', cursor, cursor, '');
      }
      if (spaces > indents[indents.length - 1]!) {
        indents.push(spaces);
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
        const rest = source.slice(cursor, end);
        const version = cursor === versionAt;
        const pattern = version
          ? /^\d+\.\d+(?:\.\d+)?/
          : /^(?:\d+:\d+|\d+x\d+|-?\d+(?:\.\d+)?)/;
        const match = pattern.exec(rest)?.[0];
        const candidate = /^[-A-Za-z0-9.:/]+/.exec(rest)![0];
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
      const name = identifier.exec(source.slice(cursor, end))?.[0];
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
      cursor += String.fromCodePoint(source.codePointAt(cursor)!).length;
      error(
        'DAC036',
        start,
        cursor,
        `The character ${JSON.stringify(source.slice(start, cursor))} is not allowed here; remove it or put text inside a quoted string.`,
        'Remove this character or place the text inside double quotes.',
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
