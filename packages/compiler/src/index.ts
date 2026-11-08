export { lex, keywords } from './lexer/index.js';
export type { LexResult, Token, TokenKind } from './lexer/index.js';
export { parse } from './parser/index.js';
export type { ParseResult } from './parser/index.js';
export { format } from './format/index.js';
export type { FormatOptions, FormatResult } from './format/index.js';
export { compile } from './lower/index.js';
export type { CompileFile, CompileResult, SymbolEntry } from './lower/index.js';
export type * as ast from './parser/ast.js';
export type { Diagnostic, SourcePosition, SourceRange } from './diagnostics.js';
export * as ir from './ir/index.js';
export { FigmaMapping, loadFigmaMapping } from './figma/index.js';
export {
  diffProjects,
  formatDiffJson,
  formatDiffText,
  elementLabel,
} from './diff/index.js';
export type { Change, ChangeKind, DiffOutput } from './diff/index.js';
export {
  builtinEnums,
  componentRefAccepts,
  enumValues,
  primitiveAcceptsChildren,
  primitiveAcceptsInteractions,
  primitiveNames,
  primitiveProps,
  slotAccepts,
  tokenCategories,
  tokenIndex,
  universalProps,
} from './metadata/index.js';
export type { PrimitiveProp, TokenIndex } from './metadata/index.js';

export { loadRegistries } from './metadata/registries.js';
export type { Registries } from './metadata/registries.js';
