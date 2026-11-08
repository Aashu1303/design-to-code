import type { Value } from '../parser/ast.js';
import type { Diagnostic } from '../diagnostics.js';
import type { TemplateValue } from '../ir/index.js';
import { loadTokens, tokenCategories } from '../tokens/index.js';
import { astValue } from './templates.js';
import { diagnostic } from './diagnostics.js';
import type { CompileFile, SymbolEntry } from './types.js';

export function tokenResolver(files: CompileFile[], loaded: ReturnType<typeof loadTokens>, diagnostics: Diagnostic[], symbols: SymbolEntry[]) {
  const seen = new Set<string>();
  return function resolve(value?: Value, expectedType?: string): TemplateValue {
    if (value?.kind === 'list') return { kind: 'list', items: value.items.map(item => resolve(item, expectedType)) };
    const spec = tokenCategories[expectedType ?? ''];
    if (!value || !spec || value.kind === 'none' || (value.kind === 'name' && spec.keywords?.includes(value.value))) return astValue(value, expectedType);
    const file = files.find(file => file.path === value.range.file)!;
    const key = `${file.path}:${value.range.start.offset}`;
    const report = (code: string, message: string) => {
      if (!seen.has(key)) diagnostics.push(diagnostic(file, value.range, code, message, `Choose a named ${spec.category} token from the design system.`));
      seen.add(key);
    };
    if (value.kind !== 'name') {
      report(['number', 'string', 'size', 'ratio', 'boolean'].includes(value.kind) ? 'DAC007' : 'DAC006', `This property needs a ${spec.category} token.`);
      return astValue(value, expectedType);
    }
    const matches = loaded.tokens.filter(token => token.type === spec.type && token.path.startsWith(`${spec.category}.`) && token.path.split('.').at(-1) === value.value);
    if (matches.length !== 1) {
      report('DAC008', matches.length ? `Token ${value.value} is ambiguous in ${spec.category}.` : `Unknown ${spec.category} token ${value.value}.`);
      return astValue(value, expectedType);
    }
    const token = matches[0]!;
    if (!seen.has(key)) symbols.push({ kind: 'token', name: token.path, file: file.path, range: value.range, declaration: false });
    seen.add(key);
    return { kind: 'token', category: spec.category, name: token.path.slice(spec.category.length + 1) };
  };
}
