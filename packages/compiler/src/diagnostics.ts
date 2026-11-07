/** Same shape as the IR's `Span` positions. Columns count UTF-16 units, like offsets. */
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

/** `line`/`column` are for display and count code points (docs/errors.md); `range` is UTF-16. */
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
