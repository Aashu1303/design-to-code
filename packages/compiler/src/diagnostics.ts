export interface SourcePosition {
  line: number;
  column: number;
  /** UTF-16 offset into the original source. */
  offset: number;
}

/** End positions are exclusive. */
export interface SourceRange {
  file: string;
  start: SourcePosition;
  end: SourcePosition;
}

export interface Diagnostic {
  file: string;
  line: number;
  column: number;
  code: string;
  severity: 'error' | 'warning';
  message: string;
  hint: string;
  frame: string;
  range: SourceRange;
}
