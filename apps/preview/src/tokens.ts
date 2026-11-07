export type Theme = Record<`--dac-${string}`, string>;

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };

const isObj = (v: Json | undefined): v is Obj =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export const cssVar = (category: string, name: string) =>
  `var(--dac-${category}-${name})`;

const alias = (v: string) =>
  /^\{[^}]+\}$/.test(v)
    ? `var(--dac-${v.slice(1, -1).replace(/\./g, '-')})`
    : v;

function dimension(v: Json | undefined): string | undefined {
  if (typeof v === 'string') return alias(v);
  if (typeof v === 'number') return `${v}px`;
  if (isObj(v) && typeof v.value === 'number' && typeof v.unit === 'string')
    return `${v.value}${v.unit}`;
  return undefined;
}

function color(v: Json): string | undefined {
  if (typeof v === 'string') return alias(v);
  if (!isObj(v)) return undefined;
  const alpha = typeof v.alpha === 'number' ? v.alpha : 1;
  if (typeof v.hex === 'string' && alpha === 1) return v.hex;
  const { colorSpace, components } = v;
  if (typeof colorSpace !== 'string' || !Array.isArray(components))
    return undefined;
  const c = components.map((n) => (typeof n === 'number' ? n : 'none'));
  return `color(${colorSpace} ${c.join(' ')} / ${alpha})`;
}

function fontFamily(v: Json | undefined): string | undefined {
  const names = Array.isArray(v) ? v : [v];
  if (!names.every((n) => typeof n === 'string')) return undefined;
  return names.map((n) => (/^[\w-]+$/.test(n) ? n : `"${n}"`)).join(', ');
}

function typography(v: Json, out: Theme, name: string) {
  if (typeof v === 'string') return void (out[`--dac-${name}`] = alias(v));
  if (!isObj(v)) return;
  const family = fontFamily(v.fontFamily);
  const size = dimension(v.fontSize);
  if (!family || !size) return;
  const weight = typeof v.fontWeight === 'number' ? v.fontWeight : 400;
  const line =
    typeof v.lineHeight === 'number' ? v.lineHeight : dimension(v.lineHeight);
  out[`--dac-${name}`] =
    `${weight} ${size}${line === undefined ? '' : `/${line}`} ${family}`;
  const spacing = dimension(v.letterSpacing);
  if (spacing) out[`--dac-${name}-letter-spacing`] = spacing;
}

function walk(node: Obj, path: string[], type: string | undefined, out: Theme) {
  const t = typeof node.$type === 'string' ? node.$type : type;
  if ('$value' in node) {
    const name = path.join('-');
    const v = node.$value as Json;
    if (t === 'typography') return typography(v, out, name);
    const css =
      t === 'color'
        ? color(v)
        : t === 'dimension'
          ? dimension(v)
          : t === 'fontFamily'
            ? fontFamily(v)
            : typeof v === 'string'
              ? alias(v)
              : typeof v === 'number'
                ? String(v)
                : undefined;
    if (css !== undefined) out[`--dac-${name}`] = css;
    return;
  }
  for (const [k, child] of Object.entries(node))
    if (!k.startsWith('$') && isObj(child)) walk(child, [...path, k], t, out);
}

// DTCG token files to CSS custom properties: `{ spacing: { md: ... } }`
// becomes `--dac-spacing-md`, matching IR token refs `{ category, name }`.
export function themeFromTokens(files: readonly unknown[]): Theme {
  const out: Theme = {};
  for (const f of files)
    if (isObj(f as Json)) walk(f as Obj, [], undefined, out);
  return out;
}
