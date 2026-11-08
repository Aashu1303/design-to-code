import type { SourceRange } from '../diagnostics.js';

export interface Name {
  text: string;
  range: SourceRange;
}

export interface Reference {
  kind: 'reference';
  name?: Name;
  variant?: Name | undefined;
  range: SourceRange;
}

export type Value =
  | Reference
  | { kind: 'list'; items: Value[]; range: SourceRange }
  | {
      kind:
        | 'string'
        | 'number'
        | 'ratio'
        | 'size'
        | 'boolean'
        | 'none'
        | 'name'
        | 'profileName';
      text: string;
      value: string;
      range: SourceRange;
    };

export interface Action {
  kind: 'go' | 'back' | 'state';
  target?: Reference | Name;
  presentation?: Name;
  range: SourceRange;
}

export interface TypeNode {
  kind: 'type';
  name: Name;
  item?: Name;
  list: boolean;
  range: SourceRange;
}

export interface Property {
  kind: 'property';
  name: Name;
  value?: Value;
  range: SourceRange;
}

export interface Interaction {
  kind: 'interaction';
  event?: Name;
  part?: Name;
  action?: Action;
  range: SourceRange;
}

export interface PropDeclaration {
  kind: 'prop';
  name: Name;
  type?: TypeNode;
  default?: Value;
  range: SourceRange;
}

export interface Block {
  kind:
    | 'component'
    | 'screen'
    | 'profile'
    | 'element'
    | 'variant'
    | 'state'
    | 'group'
    | 'props'
    | 'parts'
    | 'part';
  name?: Name | undefined;
  variant?: Name | undefined;
  base?: Reference;
  native?: Name;
  body: Node[];
  range: SourceRange;
}

export interface Use {
  kind: 'use';
  name?: Name | undefined;
  version?: Name;
  range: SourceRange;
}

export type Node =
  | Block
  | Property
  | Interaction
  | PropDeclaration
  | Use
  | {
      kind: 'children';
      range: SourceRange;
    };

export interface File {
  kind: 'file';
  body: Node[];
  comments: { text: string; range: SourceRange }[];
  range: SourceRange;
}
