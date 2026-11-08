import type { SourceRange as Span } from '../diagnostics.js';

export type ChangeKind =
  | 'screen-added'
  | 'screen-removed'
  | 'screen-targets-changed'
  | 'element-added'
  | 'element-removed'
  | 'element-moved'
  | 'prop-changed'
  | 'variant-changed'
  | 'component-swapped'
  | 'navigation-changed'
  | 'state-added'
  | 'state-removed'
  | 'state-changed'
  | 'component-added'
  | 'component-removed'
  | 'component-changed'
  | 'token-added'
  | 'token-removed'
  | 'token-changed';
export type Json =
  null | boolean | number | string | Json[] | { [key: string]: Json };
export interface Change {
  kind: ChangeKind;
  screen: string | null;
  path: string;
  elementId: string | null;
  beforeElementId?: string;
  inheritedFrom?: string;
  before?: Json;
  after?: Json;
  beforeRange?: Span;
  afterRange?: Span;
}
export interface DiffOutput {
  version: '1';
  changes: Change[];
}

// Source relocation and default provenance are not design changes.
export function semantic(value: unknown): Json {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'object') return value as Json;
  if (Array.isArray(value)) return value.map(semantic);
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .filter(([key]) => !['span', 'from', 'id', 'localId'].includes(key))
      .map(([key, child]) => [key, semantic(child)]),
  );
}
export const equal = (a: unknown, b: unknown): boolean =>
  JSON.stringify(semantic(a)) === JSON.stringify(semantic(b));
