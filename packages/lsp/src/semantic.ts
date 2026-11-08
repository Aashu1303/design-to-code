import { SemanticTokensBuilder } from 'vscode-languageserver';

import type { Token } from '@dac/compiler';

import type { Entry, ParsedFile } from './analysis.js';

export const tokenTypes = [
  'class',
  'enumMember',
  'property',
  'variable',
  'parameter',
  'namespace',
  'type',
  'enum',
  'event',
  'function',
  'keyword',
  'string',
  'number',
  'comment',
] as const;
export const tokenModifiers = ['declaration', 'readonly'] as const;

type TokenType = (typeof tokenTypes)[number];

const byKind: Record<Entry['kind'], TokenType> = {
  component: 'class',
  variant: 'enumMember',
  token: 'variable',
  id: 'parameter',
  screen: 'namespace',
  profile: 'type',
  state: 'enum',
  part: 'property',
};
const literal: Partial<Record<Token['kind'], TokenType>> = {
  STRING: 'string',
  NUMBER: 'number',
  RATIO: 'number',
  SIZE: 'number',
  VERSION: 'number',
  COMMENT: 'comment',
};
const structural = new Set(['NEWLINE', 'INDENT', 'DEDENT', 'EOF']);
const names = new Set(['UPPER', 'LOWER', 'PROFILE_NAME']);

/**
 * Highlights from the lexer, refined by what the symbol index says each name
 * is. It needs no parse tree, so half-typed files keep their colours.
 */
export function semanticTokens(file: ParsedFile, entries: Entry[] = []) {
  const builder = new SemanticTokensBuilder();
  const symbols = new Map<number, Entry>();
  for (const e of entries)
    if (e.kind !== 'token' || !symbols.has(e.range.start.offset))
      symbols.set(e.range.start.offset, e);
  const tokens = file.tokens.filter((t) => !structural.has(t.kind));
  let previous: Token | undefined;
  for (const [i, t] of tokens.entries()) {
    const next = tokens[i + 1];
    const symbol = symbols.get(t.range.start.offset);
    let type: TokenType | undefined = literal[t.kind];
    let modifiers = 0;
    if (!type && names.has(t.kind)) {
      if (symbol && symbol.kind !== 'token') type = byKind[symbol.kind];
      else if (t.kind === 'LOWER' && next?.kind === ':')
        type = previous?.kind === 'on' ? 'event' : 'property';
      else if (previous?.kind === 'on') type = 'event';
      else if (t.text === 'back' && previous?.kind === ':') type = 'function';
      else if (symbol) type = 'variable';
      else type = t.kind === 'UPPER' ? 'type' : 'variable';
      if (symbol?.declaration) modifiers |= 1;
      if (type === 'variable') modifiers |= 2;
    } else if (!type && t.kind.length > 1 && /^[a-z]+$/.test(t.kind)) {
      const action =
        t.kind === 'go' || (t.kind === 'state' && previous?.kind === ':');
      type = action ? 'function' : 'keyword';
    }
    previous = t;
    if (!type || t.range.start.line !== t.range.end.line) continue;
    builder.push(
      t.range.start.line - 1,
      t.range.start.column - 1,
      t.range.end.column - t.range.start.column,
      tokenTypes.indexOf(type),
      modifiers,
    );
  }
  return builder.build();
}
