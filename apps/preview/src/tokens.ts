import type { ir } from '@dac/compiler';

export type Theme = Record<`--dac-${string}`, string>;
export type Mode = 'light' | 'dark';

type Resolved = NonNullable<ir.Project['tokens']>[number];
type Typography = Extract<Resolved['values']['light'], { fontSize: unknown }>;

// Design systems name their surface colours differently (`background` vs the
// Material-style `surface`); each role falls back through the common names.
export const surface = {
  background: 'var(--dac-color-background, var(--dac-color-surface, #fff))',
  text: 'var(--dac-color-foreground, var(--dac-color-onSurface, var(--dac-text-fallback, #4a5568)))',
  border:
    'var(--dac-color-border, var(--dac-color-outline, rgba(0, 0, 0, 0.12)))',
};

const name = (path: string) => `--dac-${path.replace(/\./g, '-')}` as const;

export const cssVar = (category: string, token: string) =>
  `var(${name(`${category}.${token}`)})`;

const weights: Record<string, number> = {
  thin: 100,
  hairline: 100,
  'extra-light': 200,
  'ultra-light': 200,
  light: 300,
  normal: 400,
  regular: 400,
  book: 400,
  medium: 500,
  'semi-bold': 600,
  'demi-bold': 600,
  bold: 700,
  'extra-bold': 800,
  'ultra-bold': 800,
  black: 900,
  heavy: 900,
  'extra-black': 950,
  'ultra-black': 950,
};

const weight = (w: number | string) =>
  typeof w === 'number' ? w : (weights[w] ?? 400);

const dimension = (d: { value: number; unit: string }) => `${d.value}${d.unit}`;

const family = (f: string | string[]) =>
  (Array.isArray(f) ? f : [f])
    .map((n) => (/^[\w-]+$/.test(n) ? n : `"${n}"`))
    .join(', ');

function color(
  v: Extract<Resolved['values']['light'], { colorSpace: string }>,
) {
  const alpha = v.alpha ?? 1;
  if (v.hex && alpha === 1) return v.hex;
  const c = v.components.map((n) => (n === 'none' ? 'none' : n)).join(' ');
  return `color(${v.colorSpace} ${c} / ${alpha})`;
}

function set(out: Theme, token: Resolved, mode: Mode) {
  const v = token.values[mode];
  const key = name(token.path);
  switch (token.type) {
    case 'color':
      return void (out[key] = color(v as Parameters<typeof color>[0]));
    case 'dimension':
      return void (out[key] = dimension(v as Parameters<typeof dimension>[0]));
    case 'number':
      return void (out[key] = String(v));
    case 'fontWeight':
      return void (out[key] = String(weight(v as number | string)));
    case 'fontFamily':
      return void (out[key] = family(v as string | string[]));
    case 'typography': {
      const t = v as Typography;
      out[key] =
        `${weight(t.fontWeight)} ${dimension(t.fontSize)}/${t.lineHeight} ${family(t.fontFamily)}`;
      out[`${key}-letter-spacing`] = dimension(t.letterSpacing);
    }
  }
}

// The IR token table to CSS custom properties: token `spacing.md` becomes
// `--dac-spacing-md`, matching IR token refs `{ category, name }`.
export function themeFromTokens(
  tokens: ir.Project['tokens'],
  mode: Mode = 'light',
): Theme {
  const out: Theme = {};
  for (const token of tokens ?? []) set(out, token, mode);
  return out;
}
