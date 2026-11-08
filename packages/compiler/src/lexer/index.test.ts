import { scalingRatio } from '../test-timing.js';
// DAC_STRICT_TIMING=1 enforces product latency budgets; allow machine load otherwise.
const timingBudget = (ms: number) =>
  ms * (process.env.DAC_STRICT_TIMING === '1' ? 1 : 10);

import { describe, expect, test } from 'vitest';

import { keywords, lex } from './index.js';

// Vite loads raw fixture text without requiring Node runtime types in this package.
declare global {
  interface ImportMeta {
    glob(
      pattern: string,
      options: { query: string; import: string; eager: true },
    ): Record<string, string>;
  }
}

const fixtures = import.meta.glob('../../../../fixtures/listing/**/*.dac', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const catalog = import.meta.glob('../../../../docs/errors.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const scan = (source: string) => lex(source, 'example.dac');
const kinds = (source: string) =>
  scan(source).tokens.map((token) => token.kind);

describe('tokens', () => {
  test('every keyword and contextual identifier', () => {
    expect(kinds(keywords.join(' '))).toEqual([...keywords, 'NEWLINE', 'EOF']);
    expect(kinds('tap longpress sheet modal back')).toEqual([
      ...Array(5).fill('LOWER'),
      'NEWLINE',
      'EOF',
    ]);
  });

  test('every literal, identifier and punctuation', () => {
    const result = scan(
      'Button photo-1 ios/iphone-15 "a\\n\\"\\\\#" -2.5 16:9 393x852 @3.2 @3.2.1 : . = [] , <>',
    );
    expect(result.tokens.map((token) => token.kind)).toEqual([
      'UPPER',
      'LOWER',
      'PROFILE_NAME',
      'STRING',
      'NUMBER',
      'RATIO',
      'SIZE',
      '@',
      'VERSION',
      '@',
      'VERSION',
      ':',
      '.',
      '=',
      '[',
      ']',
      ',',
      '<',
      '>',
      'NEWLINE',
      'EOF',
    ]);
    expect(result.tokens[3]?.value).toBe('a\n"\\#');
    expect(result.diagnostics.map((item) => item.code)).toEqual(['DAC015']);
    expect(kinds('0 59 -3 0.5 @3.2.1 3.2')).toEqual([
      'NUMBER',
      'NUMBER',
      'NUMBER',
      'NUMBER',
      '@',
      'VERSION',
      'NUMBER',
      'NEWLINE',
      'EOF',
    ]);
  });

  test('versions require immediate adjacency to @', () => {
    expect(kinds('@ 3.2')).toEqual(['@', 'NUMBER', 'NEWLINE', 'EOF']);
    expect(scan('3.2.1').diagnostics[0]?.code).toBe('DAC037');
  });

  test('nested indentation and multi-level dedents', () => {
    expect(
      kinds(
        'screen Home\n  Stack\n    Text\n      text: "Hi"\n  Row\nscreen Next',
      ),
    ).toEqual([
      'screen',
      'UPPER',
      'NEWLINE',
      'INDENT',
      'UPPER',
      'NEWLINE',
      'INDENT',
      'UPPER',
      'NEWLINE',
      'INDENT',
      'LOWER',
      ':',
      'STRING',
      'NEWLINE',
      'DEDENT',
      'DEDENT',
      'UPPER',
      'NEWLINE',
      'DEDENT',
      'screen',
      'UPPER',
      'NEWLINE',
      'EOF',
    ]);
  });

  test('blank and comment-only lines preserve trivia without changing indentation', () => {
    const result = scan(
      'screen Home # header\n       # odd comment\n \t\n  Stack\n# final',
    );
    expect(result.diagnostics.map((item) => item.code)).toEqual(['DAC002']);
    expect(
      result.tokens
        .filter((token) => token.kind === 'COMMENT')
        .map((token) => token.text),
    ).toEqual(['# header', '# odd comment', '# final']);
    expect(
      result.tokens.filter((token) => token.kind === 'INDENT'),
    ).toHaveLength(1);
    expect(
      result.tokens.filter((token) => token.kind === 'NEWLINE'),
    ).toHaveLength(2);
    expect(scan('"a\tb" # \tcomment').diagnostics).toEqual([]);
  });

  test('BOM, CRLF, astral text, original offsets and synthetic newline', () => {
    const source = '\uFEFFscreen Home\r\n  text: "😀" # hi';
    const result = scan(source);
    expect(result.diagnostics).toEqual([]);
    expect(result.tokens[0]?.range.start).toEqual({
      line: 1,
      column: 1,
      offset: 1,
    });
    const comment = result.tokens.find((token) => token.kind === 'COMMENT')!;
    // Range columns are UTF-16 units: the emoji counts as 2.
    expect(comment.range.start).toEqual({
      line: 2,
      column: 14,
      offset: source.indexOf('#'),
    });
    for (const token of result.tokens) {
      if (token.kind !== 'NEWLINE')
        expect(
          source.slice(token.range.start.offset, token.range.end.offset),
        ).toBe(token.text);
      expect(token.range.file).toBe('example.dac');
    }
    expect(result.tokens.at(-2)?.kind).toBe('DEDENT');
    expect(result.tokens.at(-1)?.range.end.offset).toBe(source.length);
    expect(scan('').tokens.map((token) => token.kind)).toEqual(['EOF']);
    expect(scan('\uFEFF').tokens[0]?.range.start.offset).toBe(1);
    expect(scan(' \n# hi\n').tokens.map((token) => token.kind)).toEqual([
      'COMMENT',
      'EOF',
    ]);
    expect(scan('Text  \r\n').tokens[1]?.range).toEqual({
      file: 'example.dac',
      start: { line: 1, column: 7, offset: 6 },
      end: { line: 2, column: 1, offset: 8 },
    });
  });
});

describe('diagnostics and recovery', () => {
  test('DAC001 odd indentation matches catalog', () => {
    expect(
      scan('screen Home\n   targets: [ios/iphone-15]').diagnostics[0],
    ).toMatchObject({
      code: 'DAC001',
      line: 2,
      column: 1,
      message:
        'This line starts with 3 spaces; use 2 spaces for each level of nesting.',
      hint: 'Remove one leading space from this line.',
      frame: '  2 |    targets: [ios/iphone-15]\n    | ^~~',
    });
  });

  test.each([
    'screen A\n    Stack\n  Text',
    'screen A\n   Stack\n     Text\n  Row',
    'screen A\n    Stack\n  Text\n    Row\n  Text',
  ])(
    'resynchronizes indentation without follow-on diagnostics: %s',
    (source) => {
      const result = scan(source);
      expect(
        result.diagnostics.map(({ code, line }) => ({ code, line })),
      ).toEqual([{ code: 'DAC001', line: 2 }]);
      for (let index = 1; index < result.tokens.length; index++) {
        expect(result.tokens[index]!.range.start.offset).toBeGreaterThanOrEqual(
          result.tokens[index - 1]!.range.end.offset,
        );
      }
    },
  );

  test.each([
    [
      'Home\n    Text',
      2,
      4,
      2,
      'This line starts with 4 spaces; use 2 spaces to indent one level deeper.',
    ],
    [
      'Home\n       Text',
      2,
      7,
      2,
      'This line starts with 7 spaces; use 2 spaces to indent one level deeper.',
    ],
    [
      'Home\n  Stack\n    Text\n Row',
      4,
      1,
      0,
      'This line starts with 1 space; dedent to the enclosing level of 0 spaces.',
    ],
  ])(
    'DAC001 message, hint and range for %s',
    (source, line, spaces, target, message) => {
      const diagnostic = scan(source).diagnostics[0]!;
      expect(diagnostic).toMatchObject({
        code: 'DAC001',
        line,
        column: 1,
        message,
        hint: `Use ${target} leading spaces on this line.`,
        range: {
          start: { line, column: 1 },
          end: { line, column: spaces + 1 },
        },
      });
      expect(diagnostic.range.end.offset - diagnostic.range.start.offset).toBe(
        spaces,
      );
    },
  );

  test('recovery still reports independent indentation errors', () => {
    const result = scan('Home\n    Stack\n  Text\nRow\n      Text');
    expect(
      result.diagnostics.map(({ code, line }) => ({ code, line })),
    ).toEqual([
      { code: 'DAC001', line: 2 },
      { code: 'DAC001', line: 5 },
    ]);
  });

  test('DAC002 matches catalog and detects inline tabs', () => {
    const result = scan('screen Home\n\ttargets: [ios/iphone-15]');
    expect(result.diagnostics[0]).toMatchObject({
      code: 'DAC002',
      message:
        'This line contains a tab outside a quoted string or comment; replace the tab with spaces and use 2 spaces per level.',
      hint: 'Replace the leading tab with two spaces.',
      frame: '  2 | →targets: [ios/iphone-15]\n    | ^',
    });
    expect(scan('Text\t.foo').diagnostics[0]?.column).toBe(5);
  });

  test('DAC015 matches catalog, brackets reset per line and ignore strings/comments', () => {
    const result = scan(
      'screen Home\n  targets: [ios/iphone-15]\n  Stack\n    gap: md, padding: sm',
    );
    expect(result.diagnostics[0]).toMatchObject({
      code: 'DAC015',
      line: 4,
      column: 12,
      message:
        'A comma is only allowed inside [ ]; put each property on its own line.',
      hint: 'Remove the comma and move padding: sm to a new line with four leading spaces.',
      frame: '  4 |     gap: md, padding: sm\n    |            ^',
    });
    expect(
      scan('[a, [b, c]] # ,\n"[,]",\n[a\n,').diagnostics.map(
        (item) => item.code,
      ),
    ).toEqual(['DAC015', 'DAC015']);
  });

  test.each([
    ['"oops', 'DAC034', '  1 | "oops\n    | ^~~~~'],
    ['"\\t"', 'DAC035', '  1 | "\\t"\n    |  ^~'],
    ['?', 'DAC036', '  1 | ?\n    | ^'],
    ['16:', 'DAC037', '  1 | 16:\n    | ^~~'],
  ])('%s emits %s with a verified frame', (source, code, frame) => {
    expect(scan(source).diagnostics[0]).toMatchObject({
      code,
      frame,
      severity: 'error',
    });
  });

  test.each([
    '3x',
    '-16:9',
    '1.2.3',
    '12foo',
    '1:2:3',
    '1.2x3',
    '@1',
    '@1.2.3.4',
    '3.',
    '1x-2',
  ])('malformed numeric %s', (source) => {
    expect(scan(source).diagnostics[0]?.code).toBe('DAC037');
  });

  test('reports later errors, with code point columns', () => {
    const result = scan('"😀" ?\n"bad\\q"\n16x\nText');
    expect(result.diagnostics.map((item) => item.code)).toEqual([
      'DAC036',
      'DAC035',
      'DAC037',
    ]);
    expect(result.diagnostics[0]?.column).toBe(5);
    expect(result.tokens.at(-3)?.text).toBe('Text');
  });

  test('never throws on arbitrary UTF-16 input', () => {
    let seed = 42;
    for (let sample = 0; sample < 500; sample++) {
      let source = '';
      for (let index = 0; index < 100; index++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        source += String.fromCharCode(seed & 0xffff);
      }
      expect(() => scan(source)).not.toThrow();
      expect(scan(source).tokens.at(-1)?.kind).toBe('EOF');
    }
  });
});

test('all listing fixtures lex without diagnostics', () => {
  expect(Object.keys(fixtures).length).toBeGreaterThan(0);
  for (const [file, source] of Object.entries(fixtures)) {
    expect(lex(source, file).diagnostics, file).toEqual([]);
  }
});

test.each([
  ['screen Home\n   targets: [ios/iphone-15]', 'DAC001'],
  ['screen A\n    Stack', 'DAC001'],
  ['screen A\n  Stack\n    Text\n Row', 'DAC001'],
  ['screen Home\n\ttargets: [ios/iphone-15]', 'DAC002'],
  [
    'screen Home\n  targets: [ios/iphone-15]\n  Stack\n    gap: md, padding: sm',
    'DAC015',
  ],
  ['"oops', 'DAC034'],
  ['"\\t"', 'DAC035'],
  ['?', 'DAC036'],
  ['16:', 'DAC037'],
])('catalog wording and frame for %s (%s)', (source, code) => {
  const diagnostic = scan(source).diagnostics[0]!;
  const rendered = `example.dac:${diagnostic.line}:${diagnostic.column}: error ${code}: ${diagnostic.message}\n${diagnostic.frame}\n  Hint: ${diagnostic.hint}`;
  expect(Object.values(catalog)[0]).toContain(rendered);
});

const failingFixtures = import.meta.glob('./fixtures/*.dac', {
  query: '?raw',
  import: 'default',
  eager: true,
});

test('every emitted diagnostic code has a failing fixture', () => {
  expect(Object.keys(failingFixtures)).toHaveLength(7);
  for (const [file, source] of Object.entries(failingFixtures)) {
    expect(
      scan(source).diagnostics.map((diagnostic) => diagnostic.code),
    ).toEqual([file.slice(file.lastIndexOf('/') + 1, -4)]);
  }
});

test.each([
  ['a 1 '.repeat(10_000), 20_002],
  ['a'.repeat(40_000), 3],
])(
  'a 40k-character line lexes within the editor latency budget (%#)',
  (source, tokenCount) => {
    const start = performance.now();
    const result = scan(source);
    const elapsed = performance.now() - start;
    expect(result.diagnostics).toEqual([]);
    expect(result.tokens).toHaveLength(tokenCount);
    expect(result.tokens.at(-1)!.range.start).toEqual({
      line: 1,
      column: 40_001,
      offset: 40_000,
    });
    expect(elapsed).toBeLessThan(timingBudget(500));
  },
);

test('coalesces adjacent disallowed characters and resumes at valid tokens', () => {
  const result = scan('!!!😀?Text ! -2 # !!!\n"!!!"');
  expect(
    result.diagnostics.map((d) => ({
      code: d.code,
      start: d.range.start.offset,
      end: d.range.end.offset,
    })),
  ).toEqual([
    { code: 'DAC036', start: 0, end: 6 },
    { code: 'DAC036', start: 11, end: 12 },
  ]);
  expect(
    result.tokens
      .filter((t) => ['UPPER', 'NUMBER', 'COMMENT', 'STRING'].includes(t.kind))
      .map((t) => t.text),
  ).toEqual(['Text', '-2', '# !!!', '"!!!"']);
  expect(result.diagnostics[0]!.frame).toContain('^~~~~');
});

test.each([
  ['$'.repeat(320_000), 1],
  ['$ '.repeat(160_000), 160_000],
] as const)(
  'bad-character lines stay within a linear scanning budget (%#)',
  (source, count) => {
    expect(scan(source).diagnostics).toHaveLength(count);
    expect(
      scalingRatio((scale) =>
        scan(source.slice(0, (source.length / 128) * scale)),
      ),
      // Diagnostic allocation crosses GC generations; quadratic scanning still grows 64x.
    ).toBeLessThan(24);
  },
  30_000,
);
