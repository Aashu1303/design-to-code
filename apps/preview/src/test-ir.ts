import type { ir } from '@dac/compiler';

const pos = { line: 1, column: 1, offset: 0 };
export const span = { file: 'test.dac', start: pos, end: pos };

type Short = ir.Value | string | boolean | { token: string };

const value = (v: Short, key: string): ir.Value => {
  if (typeof v === 'boolean') return { kind: 'bool', value: v };
  if (typeof v === 'string')
    return {
      kind: 'enum',
      type: key[0]!.toUpperCase() + key.slice(1),
      value: v,
    };
  if ('token' in v)
    return {
      kind: 'token',
      category: key === 'width' || key === 'height' ? 'size' : 'spacing',
      name: v.token,
    };
  return v;
};

let n = 0;
export function el(
  type: string,
  props: Record<string, Short> = {},
  children: ir.Element[] = [],
  kind: ir.Element['kind'] = ['Stack', 'Row', 'List', 'Space'].includes(type)
    ? 'primitive'
    : 'native',
  interactions: ir.Interaction[] = [],
): ir.Element {
  return {
    id: `Test:${type}[${++n}]`,
    kind,
    type,
    variant: null,
    props: Object.fromEntries(
      Object.entries(props).map(([k, v]) => [
        k,
        { value: value(v, k), from: 'instance', span },
      ]),
    ),
    interactions,
    children,
    span,
  };
}

export const profile: ir.Profile = {
  name: 'ios/test',
  platform: 'ios',
  viewport: { width: 393, height: 852 },
  density: 3,
  safeArea: { top: 59, bottom: 34, leading: 0, trailing: 0 },
  span,
};

export const screen = (
  elements: ir.Element[],
  name = 'Test',
  states: ir.State[] = [],
): ir.Screen => ({
  name,
  variantOf: null,
  targets: [profile.name],
  elements,
  states,
  span,
});
