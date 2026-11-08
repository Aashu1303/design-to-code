import { CodeActionKind } from 'vscode-languageserver';
import type { CodeAction, Diagnostic, TextEdit } from 'vscode-languageserver';

const leading = (line: string) => /^[ \t]*/.exec(line)![0];

/**
 * Edits for the catalog hints that are exactly one mechanical change. Anything
 * the hint only describes in prose stays a plain diagnostic.
 */
function edits(d: Diagnostic, lines: string[]): TextEdit[] | undefined {
  const suggestion = (
    d.data as
      | { suggestion?: { replacement: string; range: TextEdit['range'] } }
      | undefined
  )?.suggestion;
  if (suggestion)
    return [{ range: suggestion.range, newText: suggestion.replacement }];
  const row = d.range.start.line;
  const line = lines[row];
  if (line === undefined) return undefined;
  const hint =
    typeof d.data === 'object' && d.data
      ? String((d.data as { hint?: string }).hint ?? '')
      : '';
  const lineRange = (end: number) => ({
    start: { line: row, character: 0 },
    end: { line: row, character: end },
  });
  switch (d.code) {
    case 'DAC001': {
      const spaces = /^Use (\d+) leading spaces? on this line\.$/.exec(
        hint,
      )?.[1];
      const count =
        spaces ??
        (hint.startsWith('Remove one leading space')
          ? String(leading(line).length - 1)
          : undefined);
      if (count === undefined) return undefined;
      return [
        {
          range: lineRange(leading(line).length),
          newText: ' '.repeat(Number(count)),
        },
      ];
    }
    case 'DAC002': {
      const indent = leading(line);
      return [
        {
          range: lineRange(indent.length),
          newText: indent.replaceAll('\t', '  '),
        },
      ];
    }
    case 'DAC015': {
      const at = d.range.start.character;
      const rest = line.slice(at + 1).trim();
      if (line[at] !== ',' || !rest) return undefined;
      return [
        {
          range: {
            start: { line: row, character: at },
            end: { line: row, character: line.length },
          },
          newText: `\n${leading(line)}${rest}`,
        },
      ];
    }
    default: {
      const m = /^(?:Replace (\S+) with|Rename (\S+) to) (\S+)\.$/.exec(hint);
      const from = m?.[1] ?? m?.[2];
      if (!m || d.range.start.line !== d.range.end.line) return undefined;
      const text = line.slice(d.range.start.character, d.range.end.character);
      if (text !== from) return undefined;
      return [{ range: d.range, newText: m[3]! }];
    }
  }
}

export function quickFixes(
  uri: string,
  diagnostics: Diagnostic[],
  lines: string[],
): CodeAction[] {
  return diagnostics.flatMap((d) => {
    const changes = edits(d, lines);
    if (!changes) return [];
    const hint = String(
      (d.data as { hint?: string } | undefined)?.hint ?? d.code,
    );
    return [
      {
        title: (d.data as { suggestion?: { replacement: string } } | undefined)
          ?.suggestion
          ? `Replace with \`${(d.data as { suggestion: { replacement: string } }).suggestion.replacement}\``
          : hint.replace(/\.$/, ''),
        kind: CodeActionKind.QuickFix,
        diagnostics: [d],
        edit: { changes: { [uri]: changes } },
      },
    ];
  });
}
