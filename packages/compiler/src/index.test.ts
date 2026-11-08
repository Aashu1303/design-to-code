import { expect, expectTypeOf, test } from 'vitest';
import type { z } from 'zod';

import { compile, ir, lex, parse, type SourceRange } from './index.js';

test('public API exposes the lexer, parser and IR', () => {
  expect(typeof lex).toBe('function');
  expect(parse('screen Home\n  Stack\n', 'a.dac').diagnostics).toEqual([]);
  expect(typeof ir.Project.safeParse).toBe('function');
  expect(compile([]).diagnostics).toEqual([]);
});

test('lexer ranges are valid IR spans', () => {
  expectTypeOf<SourceRange>().toEqualTypeOf<z.infer<typeof ir.Span>>();
  const { tokens } = lex('screen Home\n  text: "😀"\n', 'a.dac');
  for (const token of tokens)
    expect(ir.Span.safeParse(token.range).success).toBe(true);
});
