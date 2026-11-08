import type { Diagnostic, SourceRange } from '../diagnostics.js';
import { diagnostic } from '../lower/diagnostics.js';
import type { CompileFile, SymbolEntry } from '../lower/types.js';
import { keyRanges, range, syntaxErrorOffset } from './json.js';
import { TokenSchemas, TokenType, type ResolvedToken } from './values.js';

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const alias = (value: unknown) =>
  typeof value === 'string' ? /^\{([^{}]+)\}$/.exec(value)?.[1] : undefined;
type Raw = {
  path: string;
  type?: string;
  inherited?: string;
  value: unknown;
  file: CompileFile;
  range: SourceRange;
};
export const tokenCategories: Record<
  string,
  { category: string; type: string; keywords?: string[] }
> = {
  Spacing: { category: 'spacing', type: 'dimension' },
  Sizing: { category: 'size', type: 'dimension', keywords: ['fill', 'hug'] },
  Color: { category: 'color', type: 'color' },
  Colour: { category: 'color', type: 'color' },
  TextStyle: { category: 'type', type: 'typography' },
  Radius: { category: 'radius', type: 'dimension' },
};

function load(files: CompileFile[]) {
  const diagnostics: Diagnostic[] = [];
  const symbols: SymbolEntry[] = [];
  const tables = {
    light: new Map<string, Raw>(),
    dark: new Map<string, Raw>(),
  };
  const report = (file: CompileFile, at: SourceRange, message: string) =>
    diagnostics.push(
      diagnostic(
        file,
        at,
        'DAC051',
        message,
        'Repair the DTCG token definition or alias.',
      ),
    );
  for (const file of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    if (!/(^|\/)tokens\//.test(file.path) || !file.path.endsWith('.json'))
      continue;
    let data: unknown;
    try {
      data = JSON.parse(file.source.replace(/^\uFEFF/, ''));
    } catch {
      const offset = syntaxErrorOffset(file.source);
      report(file, range(file, offset), 'Malformed JSON token file.');
      continue;
    }
    const ranges = keyRanges(file);
    const theme = file.path.endsWith('.dark.json') ? 'dark' : 'light';
    const walk = (node: unknown, path: string[], inherited?: string) => {
      const at = ranges.get(JSON.stringify(path)) ?? range(file, 0);
      if (!object(node)) {
        report(file, at, 'A token or group must be an object.');
        return;
      }
      if ('$type' in node && typeof node.$type !== 'string') {
        report(file, at, 'Token $type must be a string.');
        return;
      }
      const type = typeof node.$type === 'string' ? node.$type : inherited;
      if ('$value' in node) {
        const canonical = path.join('.');
        if (!path.length) {
          report(file, at, 'A token needs a name.');
          return;
        }
        if (tables[theme].has(canonical)) {
          report(file, at, `Duplicate token ${canonical} in ${theme}.`);
          return;
        }
        tables[theme].set(canonical, {
          path: canonical,
          ...(typeof node.$type === 'string' ? { type: node.$type } : {}),
          ...(inherited ? { inherited } : {}),
          value: node.$value,
          file,
          range: at,
        });
        symbols.push({
          kind: 'token',
          name: canonical,
          file: file.path,
          range: at,
          declaration: true,
        });
        if (Object.keys(node).some((key) => !key.startsWith('$')))
          report(file, at, 'A token cannot also contain child tokens.');
        return;
      }
      for (const [key, child] of Object.entries(node)) {
        if (key.startsWith('$')) continue;
        if (/[.{}]/.test(key) || !key) {
          report(file, at, `Invalid token or group name ${key}.`);
          continue;
        }
        walk(child, [...path, key], type);
      }
    };
    walk(data, []);
  }
  for (const [path, raw] of tables.dark)
    if (!tables.light.has(path))
      report(
        raw.file,
        raw.range,
        `Dark token ${path} has no light definition.`,
      );
  const resolved = {
    light: new Map<string, { type: ResolvedToken['type']; value: unknown }>(),
    dark: new Map<string, { type: ResolvedToken['type']; value: unknown }>(),
  };
  const lightFailures = new Map<string, string>();
  for (const theme of ['light', 'dark'] as const) {
    const table = new Map([
      ...tables.light,
      ...(theme === 'dark' ? tables.dark : []),
    ]);
    const failed = new Set<string>();
    const resolve = (
      path: string,
      active: Set<string>,
    ): { type: ResolvedToken['type']; value: unknown } | undefined => {
      if (resolved[theme].has(path)) return resolved[theme].get(path);
      if (failed.has(path)) return;
      const raw = table.get(path);
      if (!raw) return;
      failed.add(path);
      const fail = (message: string) => {
        if (theme === 'light') lightFailures.set(path, message);
        if (
          theme === 'light' ||
          tables.dark.has(path) ||
          lightFailures.get(path) !== message
        )
          report(raw.file, raw.range, `${theme}: ${message}`);
      };
      if (active.has(path)) {
        fail(`Alias cycle at ${path}.`);
        return;
      }
      const next = new Set([...active, path]);
      const target = alias(raw.value);
      let referenced: ReturnType<typeof resolve>;
      if (target) {
        if (next.has(target)) {
          fail(`Alias cycle from ${path} to ${target}.`);
          return;
        }
        referenced = resolve(target, next);
        if (!referenced) {
          if (!table.has(target)) fail(`Cannot resolve alias ${target}.`);
          return;
        }
      }
      const type = TokenType.safeParse(
        raw.type ??
          referenced?.type ??
          raw.inherited ??
          (theme === 'dark'
            ? (resolved.light.get(path)?.type ??
              tables.light.get(path)?.type ??
              tables.light.get(path)?.inherited)
            : undefined),
      );
      if (!type.success) {
        fail(`Token ${path} needs a supported $type.`);
        return;
      }
      if (referenced && referenced.type !== type.data) {
        fail(`Alias ${path} has incompatible type ${referenced.type}.`);
        return;
      }
      let invalid = false;
      const expand = (value: unknown): unknown => {
        const ref = alias(value);
        if (ref) {
          if (next.has(ref)) {
            fail(`Alias cycle from ${path} to ${ref}.`);
            invalid = true;
            return null;
          }
          const token = resolve(ref, next);
          if (!token) {
            if (!table.has(ref)) fail(`Cannot resolve alias ${ref}.`);
            invalid = true;
            return null;
          }
          return token.value;
        }
        if (Array.isArray(value)) return value.map(expand);
        if (object(value))
          return Object.fromEntries(
            Object.entries(value).map(([key, item]) => [key, expand(item)]),
          );
        return value;
      };
      const value = referenced?.value ?? expand(raw.value);
      if (invalid) return;
      if (!TokenSchemas[type.data].safeParse(value).success) {
        fail(`Invalid ${type.data} value or alias in ${path}.`);
        return;
      }
      const result = { type: type.data, value };
      resolved[theme].set(path, result);
      failed.delete(path);
      return result;
    };
    for (const path of [...table.keys()].sort()) resolve(path, new Set());
  }
  const tokens: ResolvedToken[] = [];
  for (const path of [...tables.light.keys()].sort()) {
    const light = resolved.light.get(path),
      dark = resolved.dark.get(path);
    if (!light || !dark) continue;
    if (light.type !== dark.type) {
      const raw = tables.dark.get(path) ?? tables.light.get(path)!;
      report(raw.file, raw.range, `Dark token ${path} changes its type.`);
      continue;
    }
    tokens.push({
      path,
      type: light.type,
      values: { light: light.value, dark: dark.value },
    } as ResolvedToken);
  }
  return { tokens, diagnostics, symbols };
}

export function loadTokens(files: CompileFile[]): ReturnType<typeof load> {
  try {
    return load(files);
  } catch {
    const file = files.find(
      (file) => /(^|\/)tokens\//.test(file.path) && file.path.endsWith('.json'),
    );
    return {
      tokens: [],
      symbols: [],
      diagnostics: file
        ? [
            diagnostic(
              file,
              range(file, 0),
              'DAC051',
              'Token file nesting or alias depth exceeds compiler limits.',
              'Reduce the token nesting or alias chain.',
            ),
          ]
        : [],
    };
  }
}
