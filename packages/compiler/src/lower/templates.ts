import type { Block, Value as AstValue } from '../parser/ast.js';
import type {
  Interaction,
  TemplateElement,
  TemplateValue,
} from '../ir/index.js';
import { tokenCategories } from '../tokens/index.js';
import { lowerInteraction, name, primitiveNames, props } from './syntax.js';

export const astValue = (
  v?: AstValue,
  expectedType?: string,
): TemplateValue => {
  if (!v) return { kind: 'none' };
  if (v.kind === 'list')
    return {
      kind: 'list',
      items: v.items.map((item) => astValue(item, expectedType)),
    };
  if (v.kind === 'reference')
    return {
      kind: 'component',
      component: name(v.name),
      variant: v.variant?.text ?? null,
    };
  switch (v.kind) {
    case 'string':
      return { kind: 'string', value: v.value };
    case 'number':
      return { kind: 'number', value: Number(v.value) };
    case 'ratio': {
      const [width, height] = v.value.split(':').map(Number);
      return { kind: 'ratio', width: width!, height: height! };
    }
    case 'size': {
      const [width, height] = v.value.split('x').map(Number);
      return { kind: 'size', width: width!, height: height! };
    }
    case 'boolean':
      return { kind: 'bool', value: v.value === 'true' };
    case 'none':
      return { kind: 'none' };
    case 'profileName':
      return {
        kind: 'enum',
        type: 'Profile',
        value: v.value.replace('/', '-'),
      };
    case 'name':
      if (expectedType === 'Icon')
        return { kind: 'asset', assetKind: 'icon', name: v.value };
      if (expectedType === 'Image')
        return { kind: 'asset', assetKind: 'image', name: v.value };
      if (
        tokenCategories[expectedType ?? ''] &&
        !tokenCategories[expectedType ?? '']!.keywords?.includes(v.value)
      )
        return {
          kind: 'token',
          category: tokenCategories[expectedType ?? '']!.category,
          name: v.value,
        };
      if (
        expectedType &&
        !['Text', 'Number', 'Bool', 'Ratio', 'Slot'].includes(expectedType)
      )
        return { kind: 'enum', type: expectedType, value: v.value };
      return { kind: 'enum', type: expectedType ?? 'Keyword', value: v.value };
  }
};

export function createTemplateBuilder(
  nativeNames: Set<string>,
  expectedTypeFor: (component: string, property: string) => string | undefined,
  resolveValue: typeof astValue = astValue,
): (
  block: Block,
  parentLocalId: string,
  propsEnv: Set<string>,
  ordinal?: number,
) => TemplateElement {
  const template = (
    block: Block,
    parentLocalId: string,
    propsEnv: Set<string>,
    ordinal = 1,
  ): TemplateElement => {
    const type = name(block.name);
    const isPrimitive = primitiveNames.has(type);
    const pin = props(block).find(
      (property) => property.name.text === 'id',
    )?.value;
    const segment = pin?.kind === 'name' ? pin.value : `${type}[${ordinal}]`;
    const local = parentLocalId ? `${parentLocalId}/${segment}` : segment;
    const ownProps: Record<
      string,
      { value: TemplateValue; span: Block['range'] }
    > = {};
    const interactions: Interaction[] = [];
    const children: (
      TemplateElement | { kind: 'slot'; span: Block['range'] }
    )[] = [];
    const siblingCounts = new Map<string, number>();
    for (const node of block.body) {
      if (node.kind === 'property') {
        if (node.name.text === 'id') continue;
        const value =
          node.value?.kind === 'name' && propsEnv.has(node.value.value)
            ? { kind: 'prop' as const, name: node.value.value }
            : resolveValue(node.value, expectedTypeFor(type, node.name.text));
        ownProps[node.name.text] = { value, span: node.range };
      } else if (node.kind === 'interaction') {
        const interaction = lowerInteraction(node);
        if (interaction) interactions.push(interaction);
      } else if (node.kind === 'children') {
        children.push({ kind: 'slot', span: node.range });
      } else if (node.kind === 'element') {
        const childType = name(node.name);
        const ordinal = (siblingCounts.get(childType) ?? 0) + 1;
        siblingCounts.set(childType, ordinal);
        children.push(template(node, local, propsEnv, ordinal));
      }
    }
    return {
      localId: local,
      kind: isPrimitive
        ? 'primitive'
        : nativeNames.has(type)
          ? 'native'
          : 'composed',
      type,
      variant: block.variant?.text ?? null,
      props: ownProps,
      interactions,
      children,
      span: block.range,
    };
  };
  return template;
}
