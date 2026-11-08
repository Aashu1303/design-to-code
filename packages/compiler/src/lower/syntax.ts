import type {
  Block,
  Name,
  Node,
  Property as AstProperty,
  Value as AstValue,
} from '../parser/ast.js';
import type { Interaction } from '../ir/index.js';
import { primitiveNames, primitiveProps } from '../metadata/index.js';

export const primitivePropTypes: Record<
  string,
  Record<string, string | undefined>
> = Object.fromEntries(
  Object.entries(primitiveProps).map(([n, props]) => [
    n,
    Object.fromEntries(Object.entries(props).map(([k, v]) => [k, v.type])),
  ]),
);

export { primitiveNames };

export const name = (n?: Name) => n?.text ?? '';
export const kids = (b: Block, kind?: string) =>
  b.body.filter((n): n is Block => 'body' in n && (!kind || n.kind === kind));
export const nodesDeep = (nodes: Node[]): Node[] =>
  nodes.flatMap((n) => ('body' in n ? [n, ...nodesDeep(n.body)] : [n]));
export const props = (b: Block) =>
  b.body.filter((n): n is AstProperty => n.kind === 'property');
export const lowerInteraction = (node: Node): Interaction | undefined => {
  if (node.kind !== 'interaction' || !node.event || !node.action) return;
  const a = node.action;
  return {
    trigger: node.event.text as Interaction['trigger'],
    ...(node.part && { part: node.part.text }),
    action:
      a.kind === 'back'
        ? { kind: 'back' }
        : a.kind === 'state'
          ? { kind: 'state', state: name(a.target as Name) }
          : {
              kind: 'go',
              screen:
                a.target && 'name' in a.target
                  ? `${a.target.name?.text ?? ''}${a.target.variant ? `.${a.target.variant.text}` : ''}`
                  : '',
              presentation: (a.presentation?.text ?? 'push') as
                'push' | 'sheet' | 'modal',
            },
    span: node.range,
  };
};
export const blocks = (nodes: Node[]): Block[] =>
  nodes.flatMap((n) => ('body' in n ? [n, ...blocks(n.body)] : []));
export const valueNames = (v?: AstValue): Name[] => {
  if (!v) return [];
  if (v.kind === 'list') return v.items.flatMap(valueNames);
  if (v.kind === 'reference')
    return [v.name, v.variant].filter((n): n is Name => !!n);
  return v.kind === 'name' || v.kind === 'profileName'
    ? [{ text: v.value, range: v.range }]
    : [];
};
