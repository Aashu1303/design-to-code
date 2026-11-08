import { componentRefAccepts, slotAccepts } from '@dac/compiler';
import type { ast } from '@dac/compiler';
import { CompletionItemKind } from 'vscode-languageserver';
import type { CompletionItem, Range } from 'vscode-languageserver';

import type { Analysis } from './analysis.js';
import {
  acceptsChildren,
  acceptsInteractions,
  allSpecs,
  primitiveList,
  tokenNames,
} from './catalog.js';
import type { Catalog, Shape } from './catalog.js';
import {
  blocksOf,
  chainAtLine,
  isBlock,
  idOf,
  propertiesOf,
  screenFamily,
  screenName,
  screens,
  stateBlocks,
} from './cursor.js';
import type { Pos } from './cursor.js';
import { componentOf } from './hover.js';

const K = CompletionItemKind;
const word = /[A-Za-z0-9._/-]*$/;

/** Chars of the name being typed, around the cursor, so accepting an item replaces all of it. */
function wordRange(line: string, character: number, line0: number): Range {
  const before = line.slice(0, character).match(word)![0];
  const after = line.slice(character).match(/^[A-Za-z0-9._/-]*/)![0];
  return {
    start: { line: line0, character: character - before.length },
    end: { line: line0, character: character + after.length },
  };
}

type Item = [label: string, kind: CompletionItemKind, detail?: string];

const keywords = (names: string[]): Item[] => names.map((n) => [n, K.Keyword]);

export function complete(
  analysis: Analysis,
  file: string,
  text: string,
  pos: Pos,
): CompletionItem[] {
  const catalog = analysis.catalog;
  const lines = text.split(/\r?\n/);
  const line = lines[pos.line] ?? '';
  const before = line.slice(0, pos.character);
  const indent = before.match(/^ */)![0].length;
  const body = before.slice(indent);

  // Nothing to offer inside a comment or a string.
  const quotes = (before.match(/"/g) ?? []).length;
  if (quotes % 2 === 1) return [];
  const hash = before.indexOf('#');
  if (hash >= 0 && (before.slice(0, hash).match(/"/g) ?? []).length % 2 === 0)
    return [];

  const tree = analysis.files.get(file)?.ast;
  const chain = parentChain(tree, lines, pos.line, indent);
  const parent = chain.at(-1);
  const top = chain[0];
  const family =
    top?.kind === 'screen' ? screenFamily(analysis, top) : undefined;
  const set = (items: Item[]): CompletionItem[] => {
    const range = wordRange(line, pos.character, pos.line);
    const prefix = before.match(word)![0];
    return items
      .filter(([label]) => label.startsWith(prefix) && label !== prefix)
      .map(([label, kind, detail], i) => ({
        label,
        kind,
        ...(detail ? { detail } : {}),
        sortText: String(i).padStart(4, '0'),
        textEdit: { range, newText: label },
      }));
  };

  const profileNames = () =>
    (catalog?.project.profiles ?? []).map((p): Item => [
      p.name,
      K.Struct,
      `${p.platform} profile`,
    ]);
  const screenNames = (): Item[] =>
    screens(analysis).map(({ block }): Item => [
      screenName(block),
      K.Module,
      'screen',
    ]);
  const stateNames = (): Item[] => [
    ...keywords(['default']).map((i): Item => [
      i[0],
      K.EnumMember,
      'the screen as written',
    ]),
    ...(family
      ? stateBlocks(family).map((b): Item => [
          b.name!.text,
          K.EnumMember,
          'state',
        ])
      : []),
  ];

  // Interactions: `on tap: go X as sheet`, `state name`.
  const on = body.match(/^on\s+([a-z]*)$/);
  if (on) return set(keywords(['tap', 'longpress']));
  if (/^on\s+(?:tap|longpress)\s+[a-zA-Z0-9-]*$/.test(body)) {
    const holder = parent && componentOf(analysis, parent, chain);
    return set(
      (holder ? (catalog?.components.get(holder)?.parts ?? []) : []).map(
        (p): Item => [p, K.Field, 'component part'],
      ),
    );
  }
  const action = body.match(
    /^on\s+(?:tap|longpress)(?:\s+[a-z][A-Za-z0-9-]*)?\s*:\s*(.*)$/,
  );
  if (action) {
    const rest = action[1]!;
    if (/^[a-z]*$/.test(rest)) return set(keywords(['go', 'back', 'state']));
    if (/^go\s+[A-Za-z0-9.]*$/.test(rest)) return set(screenNames());
    if (/^go\s+\S+\s+as\s+[a-z]*$/.test(rest))
      return set(keywords(['sheet', 'modal']));
    if (/^go\s+\S+\s+[a-z]*$/.test(rest)) return set(keywords(['as']));
    if (/^state\s+[a-z-]*$/.test(rest)) return set(stateNames());
    return [];
  }

  // `targets: [ios/iphone-15, ` lists profiles.
  const targets = body.match(/^targets\s*:\s*\[(.*)$/);
  if (targets) {
    if (!/(^|,)\s*[a-z0-9/-]*$/.test(targets[1]!)) return [];
    const used = new Set(targets[1]!.split(',').map((s) => s.trim()));
    return set(profileNames().filter(([n]) => !used.has(n)));
  }

  // `name: value`
  const prop = body.match(/^([a-z][A-Za-z0-9-]*)\s*:\s*(.*)$/);
  if (prop && parent) {
    const [, name, rest] = prop as unknown as [string, string, string];
    if (parent.kind === 'profile' && name === 'platform')
      return set(keywords(['ios', 'android', 'web']));
    const holder = componentOf(analysis, parent, chain);
    const spec = holder
      ? allSpecs(holder, catalog).find((s) => s.name === name)
      : undefined;
    if (!spec) return [];
    let shape: Shape = spec.shape;
    // Inside `[a, b` offer the item type.
    if (shape.k === 'list') {
      if (!/^\[[^\]]*$/.test(rest)) return [];
      if (!/(^\[|,)\s*[A-Za-z0-9.-]*$/.test(rest)) return [];
      shape = shape.of;
    } else if (!/^[A-Za-z0-9.-]*$/.test(rest)) return [];
    return set(valueItems(shape, catalog, spec.default));
  }

  // `Name.` offers the variants of a component.
  const dotted = body.match(/^([A-Z][A-Za-z0-9]*)\.[A-Za-z0-9-]*$/);
  if (dotted) {
    if (!acceptsElement(parent)) return [];
    const c = catalog?.components.get(dotted[1]!);
    const prefix = body.slice(dotted[1]!.length + 1);
    const range = wordRange(line, pos.character, pos.line);
    return (c?.variants ?? [])
      .filter((v) => v.name.startsWith(prefix) && v.name !== prefix)
      .map((v, i) => ({
        label: v.name,
        kind: K.EnumMember,
        detail: `variant of ${c!.name}`,
        sortText: String(i).padStart(4, '0'),
        textEdit: {
          range: {
            ...range,
            start: { ...range.start, character: pos.character - prefix.length },
          },
          newText: v.name,
        },
      }));
  }

  // A line start: what may begin a new line under `parent`.
  if (!/^[A-Za-z][A-Za-z0-9-]*$|^$/.test(body)) return [];
  if (!parent) return set(keywords(['use', 'component', 'screen', 'profile']));
  const items: Item[] = [];
  if (parent.kind === 'state') {
    const used = new Set(blocksOf(parent).map((g) => g.name?.text));
    const ids = family ? collectIds(family) : [];
    return set(
      ids
        .filter((i) => !used.has(i))
        .map((i): Item => [i, K.Reference, 'element id']),
    );
  }
  if (parent.kind === 'profile') {
    const used = new Set(propertiesOf(parent).map((p) => p.name.text));
    return set(
      keywords(['platform', 'viewport', 'density', 'safeArea']).filter(
        ([n]) => !used.has(n),
      ),
    );
  }
  if (parent.kind === 'screen') {
    if (!propertiesOf(parent).some((p) => p.name.text === 'targets'))
      items.push([
        'targets',
        K.Property,
        'profiles this screen is designed for',
      ]);
    if (
      !blocksOf(parent).some(
        (b) => b.kind === 'state' && b.range.start.line < pos.line + 1,
      )
    )
      items.push(...elementItems(analysis), ...keywords(['state']));
    else items.push(...keywords(['state']));
    return set(items);
  }
  const holder = componentOf(analysis, parent, chain);
  if (parent.kind === 'group' || parent.kind === 'variant') {
    const used = new Set(propertiesOf(parent).map((p) => p.name.text));
    const specs = holder
      ? allSpecs(holder, catalog).filter((s) => s.name !== 'id')
      : [];
    return set(
      specs
        .filter((s) => !used.has(s.name))
        .map((s): Item => [s.name, K.Property, s.type]),
    );
  }
  if (parent.kind === 'element' || parent.kind === 'component') {
    if (parent.kind === 'component' && parent.native) return [];
    const name = parent.kind === 'element' ? parent.name?.text : undefined;
    // Properties come before children.
    const hasChild = parent.body.some(
      (n) =>
        n.range.start.line < pos.line + 1 &&
        (n.kind === 'children' || (isBlock(n) && n.kind === 'element')),
    );
    if (name && !hasChild) {
      const used = new Set(
        propertiesOf(parent)
          .filter((p) => p.range.start.line !== pos.line + 1)
          .map((p) => p.name.text),
      );
      for (const s of allSpecs(name, catalog))
        if (!used.has(s.name)) items.push([s.name, K.Property, s.type]);
      if (acceptsInteractions(name))
        for (const e of ['tap', 'longpress'])
          if (!interactionSet(parent, e, pos.line + 1))
            items.push([`on ${e}`, K.Event, 'interaction']);
    }
    if (parent.kind === 'component' || (name && acceptsChildren(name, catalog)))
      items.push(
        ...elementItems(analysis, (child) =>
          slotAccepts(
            name ? catalog?.components.get(name)?.slot?.accepts : null,
            child,
          ),
        ),
      );
    return set(items);
  }
  return [];
}

function interactionSet(parent: ast.Block, event: string, line: number) {
  return parent.body.some(
    (n) =>
      n.kind === 'interaction' &&
      n.event?.text === event &&
      n.range.start.line !== line,
  );
}

const acceptsElement = (parent: ast.Block | undefined) =>
  !!parent && ['screen', 'element', 'component'].includes(parent.kind);

/** Every component and primitive; nothing else may start an element. */
function elementItems(
  analysis: Analysis,
  accepts: (name: string) => boolean = () => true,
): Item[] {
  return [
    ...primitiveList.map((n): Item => [n, K.Class, 'layout primitive']),
    ...[...(analysis.catalog?.components.values() ?? [])].map((c): Item => [
      c.name,
      K.Class,
      c.native ? 'native component' : 'component',
    ]),
  ].filter(([name]) => accepts(name));
}

function collectIds(family: ast.Block[]): string[] {
  const out: string[] = [];
  const walk = (b: ast.Block) => {
    const id = b.kind === 'element' ? idOf(b) : undefined;
    if (id) out.push(id);
    blocksOf(b).forEach(walk);
  };
  family.forEach(walk);
  return [...new Set(out)];
}

function valueItems(
  shape: Shape,
  catalog: Catalog | undefined,
  fallback?: string,
): Item[] {
  switch (shape.k) {
    case 'token':
      return [
        ...tokenNames(catalog, shape.typeName).map((n): Item => [
          n,
          K.Color,
          `${shape.category} token`,
        ]),
        ...shape.keywords.map((n): Item => [n, K.Keyword]),
      ];
    case 'enum':
      return [
        ...shape.values.map((v): Item => [v, K.EnumMember, shape.type]),
        ...(fallback === 'none' ? keywords(['none']) : []),
      ];
    case 'bool':
      return keywords(['true', 'false']);
    case 'component': {
      const fits = (name: string) =>
        !shape.component || componentRefAccepts(shape.component, name);
      return [...(catalog?.components.values() ?? [])]
        .filter((c) => fits(c.name))
        .flatMap((c) => [
          [c.name, K.Class, 'component'] as Item,
          ...c.variants.map((v): Item => [
            `${c.name}.${v.name}`,
            K.EnumMember,
            'variant',
          ]),
        ]);
    }
    default:
      return fallback === 'none' ? keywords(['none']) : [];
  }
}

/** Blocks from the top level down to the one the cursor line nests under, by indentation. */
function parentChain(
  tree: ast.File | undefined,
  lines: string[],
  line: number,
  indent: number,
): ast.Block[] {
  for (let l = line - 1; l >= 0; l--) {
    const text = lines[l]!;
    if (!text.trim() || text.trimStart().startsWith('#')) continue;
    const at = text.length - text.trimStart().length;
    if (at < indent) return chainAtLine(tree, l + 1) ?? [];
  }
  return [];
}
