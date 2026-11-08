import type { Color, ColorInformation } from 'vscode-languageserver';

import type { Analysis } from './analysis.js';
import { toRange } from './convert.js';

const channel = (hex: string, at: number) =>
  parseInt(hex.slice(at, at + 2), 16) / 255;

/** The sRGB the editor can paint: the stored hex, else sRGB components. Other spaces have no swatch. */
function paint(value: unknown): Color | undefined {
  const v = value as {
    hex?: string;
    colorSpace?: string;
    components?: (number | 'none')[];
    alpha?: number;
  };
  if (!v || typeof v !== 'object' || !v.components) return undefined;
  const alpha = v.alpha ?? 1;
  if (v.hex)
    return {
      red: channel(v.hex, 1),
      green: channel(v.hex, 3),
      blue: channel(v.hex, 5),
      alpha,
    };
  if (v.colorSpace !== 'srgb') return undefined;
  const [red, green, blue] = v.components.map((c) => (c === 'none' ? 0 : c));
  return { red: red!, green: green!, blue: blue!, alpha };
}

export function colorsIn(analysis: Analysis, file: string): ColorInformation[] {
  const tokens = analysis.catalog?.tokens;
  if (!tokens) return [];
  // A dark override file declares dark values; everything else shows light.
  const theme = /\.dark\.json$/.test(file) ? 'dark' : 'light';
  const out: ColorInformation[] = [];
  for (const e of analysis.byFile.get(file) ?? []) {
    if (e.kind !== 'token') continue;
    const token = tokens.get(e.name);
    if (token?.type !== 'color') continue;
    const color = paint(token.values[theme]);
    if (color) out.push({ range: toRange(e.range), color });
  }
  return out;
}

const same = (a: Color, b: Color) =>
  [a.red, a.green, a.blue, a.alpha].every(
    (n, i) => Math.abs(n - [b.red, b.green, b.blue, b.alpha][i]!) < 1 / 512,
  );

/** Colours are never written in `.dac`: offer the token that has the picked colour, else keep the current one. */
export function presentations(
  analysis: Analysis,
  current: string,
  picked: Color,
): string[] {
  const matches: string[] = [];
  for (const t of analysis.catalog?.tokens.values() ?? []) {
    if (t.type !== 'color') continue;
    const c = paint(t.values.light);
    if (c && same(c, picked)) matches.push(t.path.split('.').at(-1)!);
  }
  return [...new Set(matches.length ? matches : [current])];
}
