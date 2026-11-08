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
  mode: Mode;
  /** Prototype interactions on; off means inspect without navigating. */
  proto: boolean;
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
    mode: p.get('mode') === 'dark' ? 'dark' : 'light',
    proto: p.get('proto') !== '0',
  };
}

const parseStack = (value: string) => value.split(',');

export function writeSelection(s: Selection): string {
  const p = new URLSearchParams();
  const stack = s.stack.filter(Boolean);
  if (stack.length > 0) p.set('stack', stack.join(','));
  if (s.screen) p.set('screen', s.screen);
  if (s.state) p.set('state', s.state);
  if (s.overlay)
    p.set(
      'overlay',
      [s.overlay.presentation, s.overlay.name, s.overlay.state ?? '']
        .join('/')
        .replace(/\/$/, ''),
    );
  if (s.profile) p.set('profile', s.profile);
  p.set('mode', s.mode);
  if (!s.proto) p.set('proto', '0');
  return `#${p}`;
}
