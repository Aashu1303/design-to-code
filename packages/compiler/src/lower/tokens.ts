import type { Value } from '../parser/ast.js';
import type { Diagnostic } from '../diagnostics.js';
import type { TemplateValue } from '../ir/index.js';
import { tokenCategories, type loadTokens } from '../tokens/index.js';
import { astValue } from './templates.js';
import { diagnostic } from './diagnostics.js';
import type { CompileFile, SymbolEntry } from './types.js';

export function tokenResolver(
  files: CompileFile[],
  loaded: ReturnType<typeof loadTokens>,
  diagnostics: Diagnostic[],
  symbols: SymbolEntry[],
) {
  const seen = new Set<string>();
  const byLeaf = new Map<string, typeof loaded.tokens>();
  for (const token of loaded.tokens) {
    const category = token.path.split('.')[0];
    const leaf = token.path.split('.').at(-1);
    const key = `${category}:${token.type}:${leaf}`;
    const matches = byLeaf.get(key) ?? [];
    matches.push(token);
    byLeaf.set(key, matches);
  }
  return function resolve(value?: Value, expectedType?: string): TemplateValue {
    if (value?.kind === 'list')
      return {
        kind: 'list',
        items: value.items.map((item) => resolve(item, expectedType)),
      };
    const kinds: Record<string, string> = {
      Text: 'string',
      Number: 'number',
      Bool: 'boolean',
      Ratio: 'ratio',
      Icon: 'name',
      Image: 'name',
    };
    if (
      value &&
      value.kind !== 'none' &&
      expectedType &&
      !tokenCategories[expectedType]
    ) {
      const expectedKind = kinds[expectedType] ?? 'name';
      if (value.kind !== expectedKind && value.kind !== 'reference') {
        const file = files.find((f) => f.path === value.range.file)!;
        diagnostics.push(
          diagnostic(
            file,
            value.range,
            'DAC006',
            `This property needs ${expectedType}.`,
            `Use a value of type ${expectedType}.`,
          ),
        );
      } else if (kinds[expectedType] && value.kind === 'reference') {
        const file = files.find((f) => f.path === value.range.file)!;
        diagnostics.push(
          diagnostic(
            file,
            value.range,
            'DAC006',
            `This property needs ${expectedType}.`,
            `Use a value of type ${expectedType}.`,
          ),
        );
      }
    }
    const spec = tokenCategories[expectedType ?? ''];
    if (
      !value ||
      !spec ||
      value.kind === 'none' ||
      (value.kind === 'name' && spec.keywords?.includes(value.value))
    )
      return astValue(value, expectedType);
    const file = files.find((file) => file.path === value.range.file)!;
    const key = `${file.path}:${value.range.start.offset}`;
    const report = (code: string, message: string) => {
      if (!seen.has(key))
        diagnostics.push(
          diagnostic(
            file,
            value.range,
            code,
            message,
            `Choose a named ${spec.category} token from the design system.`,
          ),
        );
      seen.add(key);
    };
    if (value.kind !== 'name') {
      report(
        ['number', 'string', 'size', 'ratio', 'boolean'].includes(value.kind)
          ? 'DAC007'
          : 'DAC006',
        `This property needs a ${spec.category} token.`,
      );
      return astValue(value, expectedType);
    }
    const matches =
      byLeaf.get(`${spec.category}:${spec.type}:${value.value}`) ?? [];
    if (matches.length !== 1) {
      report(
        'DAC008',
        matches.length
          ? `Token ${value.value} is ambiguous in ${spec.category}.`
          : `Unknown ${spec.category} token ${value.value}.`,
      );
      return astValue(value, expectedType);
    }
    const token = matches[0]!;
    if (!seen.has(key))
      symbols.push({
        kind: 'token',
        name: token.path,
        file: file.path,
        range: value.range,
        declaration: false,
      });
    seen.add(key);
    return {
      kind: 'token',
      category: spec.category,
      name: token.path.slice(spec.category.length + 1),
    };
  };
}
