import type {
  Block,
  File,
  Name,
  Node,
  PropDeclaration,
  Value as AstValue,
} from '../parser/ast.js';
import type { CompileFile, SymbolEntry } from './types.js';
import { kids, name, primitiveNames, props, valueNames } from './syntax.js';

export function collectSymbols(
  parsed: { file: CompileFile; ast: File }[],
): SymbolEntry[] {
  const result: SymbolEntry[] = [];
  const componentNames = new Set(
    parsed.flatMap(({ ast }) =>
      ast.body
        .filter((n): n is Block => 'body' in n && n.kind === 'component')
        .map((b) => name(b.name)),
    ),
  );
  const builtInTypes = new Set([
    'Text',
    'Number',
    'Bool',
    'Ratio',
    'Icon',
    'Image',
    'Slot',
  ]);
  const add = (
    kind: SymbolEntry['kind'],
    n: Name | undefined,
    file: string,
    declaration: boolean,
  ) => {
    if (n)
      result.push({ kind, name: n.text, file, range: n.range, declaration });
  };
  const value = (
    v: AstValue | undefined,
    file: string,
    ownerProps: Set<string>,
  ) => {
    if (!v) return;
    if (v.kind === 'list')
      return v.items.forEach((item) => value(item, file, ownerProps));
    if (v.kind === 'reference') {
      add('component', v.name, file, false);
      add('variant', v.variant, file, false);
    } else if (v.kind === 'name' && !ownerProps.has(v.value)) {
      add('token', { text: v.value, range: v.range }, file, false);
    }
  };
  const interaction = (node: Node, file: string) => {
    if (node.kind !== 'interaction' || !node.action) return;
    if (
      node.action.kind === 'go' &&
      node.action.target &&
      'name' in node.action.target
    ) {
      add('screen', node.action.target.name, file, false);
      add('variant', node.action.target.variant, file, false);
    } else if (
      node.action.kind === 'state' &&
      node.action.target &&
      'text' in node.action.target
    ) {
      add('state', node.action.target, file, false);
    }
  };
  const element = (block: Block, file: string, ownerProps: Set<string>) => {
    if (!primitiveNames.has(name(block.name)))
      add('component', block.name, file, false);
    add('variant', block.variant, file, false);
    for (const property of props(block)) {
      if (property.name.text === 'id' && property.value?.kind === 'name')
        add(
          'id',
          { text: property.value.value, range: property.value.range },
          file,
          true,
        );
      value(property.value, file, ownerProps);
    }
    block.body.forEach((node) => interaction(node, file));
    kids(block, 'element').forEach((child) => element(child, file, ownerProps));
  };
  for (const { file, ast } of parsed) {
    const declarations = ast.body.filter((n): n is Block => 'body' in n);
    for (const block of declarations) {
      if (block.kind === 'profile') add('profile', block.name, file.path, true);
      if (block.kind === 'component') {
        add('component', block.name, file.path, true);
        if (block.base?.name)
          add('component', block.base.name, file.path, false);
        const declarationNodes = kids(block, 'props')[0]?.body ?? [];
        const propNodes = declarationNodes.filter(
          (n): n is PropDeclaration => n.kind === 'prop',
        );
        const ownerProps = new Set(propNodes.map((p) => name(p.name)));
        for (const prop of propNodes) {
          if (
            prop.type &&
            componentNames.has(prop.type.name.text) &&
            !builtInTypes.has(prop.type.name.text)
          )
            add('component', prop.type.name, file.path, false);
          if (prop.type?.item && componentNames.has(prop.type.item.text))
            add('component', prop.type.item, file.path, false);
          value(prop.default, file.path, ownerProps);
        }
        for (const variant of kids(block, 'variant')) {
          add('variant', variant.name, file.path, true);
          for (const property of props(variant))
            value(property.value, file.path, ownerProps);
        }
        kids(block, 'element').forEach((root) =>
          element(root, file.path, ownerProps),
        );
      }
      if (block.kind === 'screen') {
        if (block.variant) {
          add('screen', block.name, file.path, false);
          add('variant', block.variant, file.path, true);
        } else add('screen', block.name, file.path, true);
        if (block.base?.name) add('screen', block.base.name, file.path, false);
        const targets = props(block).find(
          (p) => p.name.text === 'targets',
        )?.value;
        for (const target of valueNames(targets))
          add('profile', target, file.path, false);
        kids(block, 'element').forEach((root) =>
          element(root, file.path, new Set()),
        );
        for (const state of kids(block, 'state')) {
          add('state', state.name, file.path, true);
          for (const group of kids(state, 'group')) {
            add('id', group.name, file.path, false);
            for (const property of props(group))
              value(property.value, file.path, new Set());
            group.body.forEach((node) => interaction(node, file.path));
          }
        }
        for (const group of kids(block, 'group')) {
          add('id', group.name, file.path, false);
          for (const property of props(group))
            value(property.value, file.path, new Set());
          group.body.forEach((node) => interaction(node, file.path));
        }
      }
    }
  }
  return result;
}

export function collectTokenSymbols(files: CompileFile[]): SymbolEntry[] {
  const result: SymbolEntry[] = [];
  for (const file of files) {
    if (
      (!file.path.includes('/tokens/') && !file.path.startsWith('tokens/')) ||
      !file.path.endsWith('.json')
    )
      continue;
    let data: unknown;
    try {
      data = JSON.parse(file.source);
    } catch {
      continue;
    }
    let cursor = 0;
    const walk = (node: unknown): void => {
      if (!node || typeof node !== 'object' || Array.isArray(node)) return;
      for (const [key, value] of Object.entries(node)) {
        const quotedKey = JSON.stringify(key);
        const keyStart = file.source.indexOf(quotedKey, cursor);
        if (keyStart < 0) continue;
        cursor = keyStart + quotedKey.length;
        if (
          !key.startsWith('$') &&
          value &&
          typeof value === 'object' &&
          '$value' in value
        ) {
          const start = keyStart + 1;
          const end = start + key.length;
          const prefix = file.source.slice(0, start);
          const line = prefix.split('\n').length;
          const column = start - prefix.lastIndexOf('\n');
          result.push({
            kind: 'token',
            name: key,
            file: file.path,
            declaration: true,
            range: {
              file: file.path,
              start: { line, column, offset: start },
              end: { line, column: column + key.length, offset: end },
            },
          });
        }
        walk(value);
      }
    };
    walk(data);
  }
  return result;
}
