import type { Mode } from './tokens.js';

export interface Selection {
  screen?: string | undefined;
  state?: string | undefined;
  profile?: string | undefined;
  mode: Mode;
}

// Kept in the URL hash so a reload (or a restarted server) lands on the same view.
export function readSelection(hash: string): Selection {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  return {
    screen: p.get('screen') ?? undefined,
    state: p.get('state') ?? undefined,
    profile: p.get('profile') ?? undefined,
    mode: p.get('mode') === 'dark' ? 'dark' : 'light',
  };
}

export function writeSelection(s: Selection): string {
  const p = new URLSearchParams();
  if (s.screen) p.set('screen', s.screen);
  if (s.state) p.set('state', s.state);
  if (s.profile) p.set('profile', s.profile);
  p.set('mode', s.mode);
  return `#${p}`;
}
