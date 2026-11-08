import type { Registries } from '../metadata/registries.js';
import type { Value } from '../parser/ast.js';
import type { Diagnostic } from '../diagnostics.js';
import type { TemplateValue } from '../ir/index.js';
import { tokenCategories, type loadTokens } from '../tokens/index.js';
import { componentRefAccepts, tokenIndex } from '../metadata/index.js';
import { astValue } from './templates.js';
import { diagnostic } from './diagnostics.js';
import type { CompileFile, SymbolEntry } from './types.js';

export function tokenResolver(
  files: CompileFile[],
  loaded: ReturnType<typeof loadTokens>,
  diagnostics: Diagnostic[],
  symbols: SymbolEntry[],
  componentNames = new Set<string>(),
  registries: Registries = {},
) {
  const seen = new Set<string>();
  const index = tokenIndex(loaded.tokens);
  return function resolve(value?: Value, expectedType?: string): TemplateValue {
    const typeError = () => {
      if (!value) return;
      const key = `${value.range.file}:${value.range.start.offset}`;
      if (seen.has(key)) return;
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
      seen.add(key);
    };
    const list = expectedType?.endsWith('[]');
    const itemType = list ? expectedType!.slice(0, -2) : expectedType;
    if (value?.kind === 'list') {
      if (expectedType && !list) typeError();
      return {
        kind: 'list',
        items: value.items.map((item) => resolve(item, itemType)),
      };
    }
    if (list && value && value.kind !== 'none') typeError();
    expectedType = itemType;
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
      const component =
        componentNames.has(expectedType) && !kinds[expectedType];
      if (
        component
          ? value.kind !== 'reference' ||
            !componentRefAccepts(expectedType, value.name?.text ?? '')
          : value.kind !== (kinds[expectedType] ?? 'name')
      )
        typeError();
    }
    if (value?.kind === 'name' && expectedType) {
      const asset = expectedType === 'Icon' || expectedType === 'Image';
      const allowed = asset
        ? registries.assets?.[expectedType === 'Icon' ? 'icons' : 'images']
        : registries.enums?.[expectedType];
      const key = `${value.range.file}:${value.range.start.offset}`;
      if (allowed && !allowed.includes(value.value) && !seen.has(key)) {
        const file = files.find((f) => f.path === value.range.file)!;
        diagnostics.push(
          diagnostic(
            file,
            value.range,
            asset ? 'DAC055' : 'DAC053',
            `Unknown ${expectedType} value ${value.value}.`,
            `Choose a declared ${expectedType} value.`,
            allowed,
          ),
        );
        seen.add(key);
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
            code === 'DAC008' &&
              value.kind === 'name' &&
              !index.matches(expectedType!, value.value).length
              ? [...index.leaves(expectedType!), ...(spec.keywords ?? [])]
              : [],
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
    const matches = index.matches(expectedType!, value.value);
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
