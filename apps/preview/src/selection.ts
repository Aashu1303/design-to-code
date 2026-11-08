import type { Mode } from './tokens.js';

export interface Overlay {
  name: string;
  presentation: 'sheet' | 'modal';
  state?: string | undefined;
}

export interface Selection {
  /** Navigation stack below the current screen, oldest first. */
  stack: string[];
  screen?: string | undefined;
  state?: string | undefined;
  overlay?: Overlay | undefined;
  profile?: string | undefined;
  zoom: number;
  mode: Mode;
  /** Prototype interactions on; off means inspect without navigating. */
  proto: boolean;
  before?: string | undefined;
  after?: string | undefined;
}

// A stack entry is `Screen`, `Screen.variant` or `Screen.variant@state`.
export function entryOf(screen: string | undefined, state?: string): string {
  if (!screen) return '';
  return state ? `${screen}@${state}` : screen;
}

export function parseEntry(entry: string): {
  screen?: string | undefined;
  state?: string | undefined;
} {
  const at = entry.lastIndexOf('@');
  const screen = at < 0 ? entry : entry.slice(0, at);
  const state = at < 0 ? undefined : entry.slice(at + 1);
  return { screen: screen || undefined, state: state || undefined };
}

// Kept in the URL hash so a reload (or a restarted server) lands on the same view.
export function readSelection(hash: string): Selection {
  const p = new URLSearchParams(hash.replace(/^#,?/, ''));
  const overlay = p.get('overlay');
  const [form, name, overlayState] = overlay
    ? overlay.split(/[/@]/)
    : [undefined, undefined, undefined];
  return {
    stack: p.get('stack') ? parseStack(p.get('stack')!) : [],
    screen: p.get('screen') ?? undefined,
    state: p.get('state') ?? undefined,
    overlay: name
      ? {
          name,
          presentation: form === 'modal' ? 'modal' : 'sheet',
          state: overlayState || undefined,
        }
      : undefined,
    profile: p.get('profile') ?? undefined,
    zoom: parseZoom(p.get('zoom')),
    mode: p.get('mode') === 'dark' ? 'dark' : 'light',
    proto: p.get('proto') !== '0',
    before: p.get('before') ?? undefined,
    after: p.get('after') ?? undefined,
  };
}

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5] as const;
export function validZoom(value: number): number {
  return ZOOMS.includes(value as (typeof ZOOMS)[number]) ? value : 1;
}

function parseZoom(value: string | null): number {
  const parsed = value === null ? 1 : Number(value);
  return Number.isFinite(parsed) ? validZoom(parsed) : 1;
}

const parseStack = (value: string) => value.split(',').filter(Boolean);

// `/`, `,` and `@` are legal in the hash and only separate fields here, so
// keep them readable instead of URLSearchParams' percent-encoding.
const enc = (v: string) =>
  encodeURIComponent(v)
    .replace(/%2F/g, '/')
    .replace(/%2C/g, ',')
    .replace(/%40/g, '@');

export function writeSelection(s: Selection): string {
  const parts: string[] = [];
  const put = (k: string, v: string | undefined) => {
    if (v) parts.push(`${k}=${enc(v)}`);
  };
  const stack = s.stack.filter(Boolean);
  put('stack', stack.length > 0 ? stack.join(',') : undefined);
  put('screen', s.screen);
  put('state', s.state);
  if (s.overlay)
    put(
      'overlay',
      [s.overlay.presentation, s.overlay.name, s.overlay.state ?? '']
        .join('/')
        .replace(/\/$/, ''),
    );
  put('profile', s.profile);
  if (s.zoom !== 1) put('zoom', String(validZoom(s.zoom)));
  put('mode', s.mode);
  if (!s.proto) put('proto', '0');
  put('before', s.before);
  put('after', s.after);
  return `#${parts.join('&')}`;
}
