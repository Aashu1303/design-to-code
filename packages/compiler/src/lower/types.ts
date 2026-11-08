import type { Diagnostic, SourceRange } from '../diagnostics.js';
import type { Project } from '../ir/index.js';

export interface CompileFile {
  path: string;
  source: string;
}
export interface SymbolEntry {
  kind:
    | 'component'
    | 'screen'
    | 'profile'
    | 'token'
    | 'variant'
    | 'state'
    | 'id'
    | 'part';
  name: string;
  owner?: string;
  file: string;
  range: SourceRange;
  declaration: boolean;
}
export interface CompileResult {
  project?: Project;
  registries?: import('../metadata/registries.js').Registries;
  figmaMapping?: import('../figma/index.js').FigmaMapping;
  diagnostics: Diagnostic[];
  symbols: SymbolEntry[];
}
