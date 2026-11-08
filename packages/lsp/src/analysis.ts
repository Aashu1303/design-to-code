import { compile, lex, parse } from '@dac/compiler';
import type {
  CompileResult,
  Diagnostic,
  SymbolEntry,
  Token,
  ast,
} from '@dac/compiler';

import { catalogOf } from './catalog.js';
import type { Catalog } from './catalog.js';

export interface SourceFile {
  /** Project-relative, forward slashes: the path the compiler sees. */
  path: string;
  text: string;
}

export interface ParsedFile extends SourceFile {
  tokens: Token[];
  ast: ast.File | undefined;
}

export type SourceFileCache = Map<string, ParsedFile>;

/** A symbol plus the identity that decides which other entries mean the same thing. */
export interface Entry extends SymbolEntry {
  key: string;
}

export interface Analysis {
  root: string;
  files: Map<string, ParsedFile>;
  diagnostics: Diagnostic[];
  catalog: Catalog | undefined;
  entries: Entry[];
  byFile: Map<string, Entry[]>;
  byKey: Map<string, Entry[]>;
}

const nameKinds = new Set(['component', 'screen']);

function parsedFile(source: SourceFile, cache: SourceFileCache): ParsedFile {
  const hit = cache.get(source.path);
  if (hit?.text === source.text) return hit;
  const isDac = source.path.endsWith('.dac');
  const file: ParsedFile = {
    ...source,
    tokens: isDac ? lex(source.text, source.path).tokens : [],
    ast: isDac ? parse(source.text, source.path).ast : undefined,
  };
  cache.set(source.path, file);
  return file;
}

export function analyze(
  root: string,
  sources: SourceFile[],
  cache: SourceFileCache,
  previous?: Catalog,
): Analysis {
  const files = new Map(
    sources.map((s) => [s.path, parsedFile(s, cache)] as const),
  );
  for (const path of cache.keys()) if (!files.has(path)) cache.delete(path);
  const compiled = sources.map(({ path, text }) => ({ path, source: text }));
  const result: CompileResult = compile(compiled);
  const entries = identify(result.symbols, files);
  const byFile = new Map<string, Entry[]>();
  const byKey = new Map<string, Entry[]>();
  for (const e of entries) {
    byFile.set(e.file, [...(byFile.get(e.file) ?? []), e]);
    byKey.set(e.key, [...(byKey.get(e.key) ?? []), e]);
  }
  return {
    root,
    files,
    diagnostics: result.diagnostics,
    catalog: catalogOf(compiled, result, previous),
    entries,
    byFile,
    byKey,
  };
}

const startOf = (e: SymbolEntry) => e.range.start.offset;

/**
 * Names are global except variants (per owner) and ids/states (per top-level
 * block); the index has no owner field, so recover it from position.
 */
function identify(
  symbols: SymbolEntry[],
  files: Map<string, ParsedFile>,
): Entry[] {
  const out: Entry[] = [];
  const families = inheritance(files);
  const perFile = new Map<string, SymbolEntry[]>();
  for (const s of symbols)
    perFile.set(s.file, [...(perFile.get(s.file) ?? []), s]);
  for (const [file, list] of perFile) {
    const blocks = (files.get(file)?.ast?.body ?? []).filter(
      (n): n is ast.Block => 'body' in n,
    );
    const sorted = [...list].sort((a, b) => startOf(a) - startOf(b));
    const claimed = new Set(
      sorted.filter((e) => e.kind !== 'token').map((e) => startOf(e)),
    );
    let declaredOwner: string | undefined;
    let previous: SymbolEntry | undefined;
    for (const e of sorted) {
      // A bare name is indexed as a token even where it is an id or state.
      if (e.kind === 'token' && claimed.has(startOf(e))) continue;
      let key = `${e.kind}:${e.name}`;
      if (e.kind === 'part') key = `part:${e.owner ?? '?'}.${e.name}`;
      else if (e.kind === 'variant') {
        const adjacent =
          previous &&
          nameKinds.has(previous.kind) &&
          previous.range.end.line === e.range.start.line &&
          previous.range.end.column + 1 === e.range.start.column;
        const owner = adjacent ? previous!.name : declaredOwner;
        key = `variant:${owner ?? '?'}.${e.name}`;
      } else if (e.kind === 'id' || e.kind === 'state') {
        const block = blocks.find(
          (b) =>
            b.range.start.line <= e.range.start.line &&
            e.range.start.line <= b.range.end.line,
        );
        const family = block ? families.get(block) : undefined;
        key = `${e.kind}:${family ?? `${file}:${block?.range.start.line ?? 0}`}:${e.name}`;
      }
      if (e.declaration && nameKinds.has(e.kind)) declaredOwner = e.name;
      previous = e;
      out.push({ ...e, key });
    }
  }
  return out;
}

export function entryAt(
  analysis: Analysis,
  file: string,
  position: { line: number; character: number },
): Entry | undefined {
  const line = position.line + 1;
  const column = position.character + 1;
  const hits = (analysis.byFile.get(file) ?? []).filter(
    (e) =>
      e.range.start.line === line &&
      e.range.start.column <= column &&
      column <= e.range.end.column,
  );
  // On a `Button.primary` seam prefer the part the cursor is inside.
  return hits.find((e) => column < e.range.end.column) ?? hits[hits.length - 1];
}

const identify1 = (kind: string, name?: ast.Name, variant?: ast.Name) =>
  `${kind}:${name?.text ?? ''}${variant ? `.${variant.text}` : ''}`;
const identity = (b: ast.Block) => identify1(b.kind, b.name, b.variant);

/**
 * Top-level blocks that extend one another share ids and states: maps each
 * block to the identity of the root of its `extends` chain, from the AST.
 */
function inheritance(files: Map<string, ParsedFile>): Map<ast.Block, string> {
  const blocks = [...files.values()].flatMap((f) =>
    (f.ast?.body ?? []).filter(
      (n): n is ast.Block =>
        'body' in n && (n.kind === 'screen' || n.kind === 'component'),
    ),
  );
  const byIdentity = new Map(blocks.map((b) => [identity(b), b] as const));
  const out = new Map<ast.Block, string>();
  for (const block of blocks) {
    const seen = new Set<ast.Block>();
    let root = block;
    while (!seen.has(root) && root.base?.name) {
      seen.add(root);
      const next = byIdentity.get(
        identify1(root.kind, root.base.name, root.base.variant),
      );
      if (!next) break;
      root = next;
    }
    out.set(block, identity(root));
  }
  return out;
}
