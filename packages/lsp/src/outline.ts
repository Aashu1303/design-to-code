import { SymbolKind } from 'vscode-languageserver';
import type { DocumentSymbol } from 'vscode-languageserver';
import type { ast } from '@dac/compiler';

import { toRange } from './convert.js';

const kinds: Partial<Record<ast.Block['kind'], SymbolKind>> = {
  screen: SymbolKind.Namespace,
  component: SymbolKind.Class,
  profile: SymbolKind.Interface,
  variant: SymbolKind.EnumMember,
  state: SymbolKind.Event,
};
// Elements stay out of the outline; only these nest.
const nests = new Set<ast.Block['kind']>(['screen', 'component']);

function symbols(body: ast.Node[]): DocumentSymbol[] {
  return body.flatMap((node) => {
    if (!('body' in node) || !node.name) return [];
    const kind = kinds[node.kind];
    if (kind === undefined) return [];
    return [
      {
        name: node.variant
          ? `${node.name.text}.${node.variant.text}`
          : node.name.text,
        kind,
        range: toRange(node.range),
        selectionRange: toRange(node.name.range),
        children: nests.has(node.kind) ? symbols(node.body) : [],
      },
    ];
  });
}

export const outline = (file: ast.File): DocumentSymbol[] => symbols(file.body);
