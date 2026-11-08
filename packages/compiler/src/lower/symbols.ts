import type {
  Block,
  File,
  Name,
  Node,
  PropDeclaration,
  Value as AstValue,
} from '../parser/ast.js';
import type { CompileFile, SymbolEntry } from './types.js';
import {
  blocks,
  kids,
  name,
  primitiveNames,
  props,
  valueNames,
} from './syntax.js';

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
  const declarations = parsed.flatMap(({ ast }) =>
    ast.body.filter((n): n is Block => 'body' in n),
  );
  const partOwner = (owner: string) =>
    declarations.find((b) => b.kind === 'component' && name(b.name) === owner)
      ?.base?.name?.text ?? owner;
  const groupOwner = (screen: Block, group: Block): string => {
    const find = (root: Block): Block | undefined =>
      blocks(root.body).find(
        (b) =>
          b.kind === 'element' &&
          props(b).some(
            (p) =>
              p.name.text === 'id' &&
              p.value?.kind === 'name' &&
              p.value.value === name(group.name),
          ),
      );
    const base = declarations.find(
      (b) =>
        b.kind === 'screen' &&
        !b.variant &&
        name(b.name) === screen.base?.name?.text,
    );
    return name((find(screen) ?? (base && find(base)))?.name);
  };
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
    }
  };
  const part = (
    n: Name | undefined,
    file: string,
    owner: string,
    declaration: boolean,
  ) => {
    if (n)
      result.push({
        kind: 'part',
        name: n.text,
        owner: declaration ? owner : partOwner(owner),
        file,
        range: n.range,
        declaration,
      });
  };
  const interaction = (node: Node, file: string, owner = '') => {
    if (node.kind !== 'interaction' || !node.action) return;
    part(node.part, file, owner, false);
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
    block.body.forEach((node) => interaction(node, file, name(block.name)));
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
        for (const blockPart of kids(block, 'parts').flatMap((b) =>
          kids(b, 'part'),
        ))
          part(blockPart.name, file.path, name(block.name), true);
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
            group.body.forEach((node) =>
              interaction(node, file.path, groupOwner(block, group)),
            );
          }
        }
        for (const group of kids(block, 'group')) {
          add('id', group.name, file.path, false);
          for (const property of props(group))
            value(property.value, file.path, new Set());
          group.body.forEach((node) =>
            interaction(node, file.path, groupOwner(block, group)),
          );
        }
      }
    }
  }
  return result;
}
