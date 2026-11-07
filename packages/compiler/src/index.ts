export const placeholder = 'compiler';

export { lex, keywords } from './lexer/index.js';
export type { LexResult, Token, TokenKind } from './lexer/index.js';
export type { Diagnostic, SourcePosition, SourceRange } from './diagnostics.js';
