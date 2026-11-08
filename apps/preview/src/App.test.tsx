import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import type { Change } from '@dac/compiler';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { App, marksFor } from './App.js';
import type { LiveState } from './live.js';
import { listing, listingProject, rasoi } from './test-project.js';

beforeEach(() => window.history.replaceState(null, '', '#'));
afterEach(cleanup);
afterEach(() => vi.unstubAllGlobals());

const error = (file = 'screens/ListingDetail.dac'): LiveState => ({
  ...listing(),
  project: listing().project,
  stale: true,
  diagnostics: [
    {
      file,
      line: 7,
      column: 3,
      code: 'DAC002',
      severity: 'error',
      message: 'Unknown component "Bogus".',
      hint: 'Check the spelling.',
      frame: '',
      range: {
        file,
        start: { line: 7, column: 3, offset: 0 },
        end: { line: 7, column: 8, offset: 5 },
      },
    },
  ],
});

test('renders the compiled listing, lists its screens and renders the picked one', () => {
  render(<App live={listing()} />);
  expect(screen.queryByRole('alert')).toBeNull();
  const nav = screen.getByRole('navigation', { name: 'Screens' });
  expect(nav.textContent).toContain('ListingDetail');
  expect(nav.textContent).toContain('ContactSheet');

  fireEvent.click(screen.getByRole('button', { name: 'ListingDetail' }));
  fireEvent.change(screen.getByRole('combobox', { name: /Profile/ }), {
    target: { value: 'ios/iphone-15' },
  });
  const vp = screen.getByTestId('viewport');
  expect(
    vp.querySelector('[data-id="ListingDetail:attributes"]'),
  ).not.toBeNull();
  expect(vp.style.width).toBe('393px');

  fireEvent.click(screen.getByRole('button', { name: 'ContactSheet' }));
  expect(
    screen.getByTestId('viewport').querySelector('[data-id^="ContactSheet:"]'),
  ).not.toBeNull();

  fireEvent.change(screen.getByRole('combobox', { name: /Profile/ }), {
    target: { value: 'android/compact' },
  });
  expect(screen.getByTestId('viewport').style.width).toBe('360px');
});

test('waits for the first compile', () => {
  render(<App live={undefined} />);
  expect(screen.getByText(/Waiting for the compiler/)).not.toBeNull();
  expect(screen.queryByTestId('viewport')).toBeNull();
});

test('the theme switch swaps token values on the frame', () => {
  render(<App live={listing()} />);
  const bg = () =>
    screen
      .getByTestId('viewport')
      .style.getPropertyValue('--dac-color-background');
  const light = bg();
  fireEvent.change(screen.getByRole('combobox', { name: 'Theme' }), {
    target: { value: 'dark' },
  });
  expect(bg()).not.toBe(light);
  expect(window.location.hash).toContain('mode=dark');
});

test('compile errors overlay with location, code, message and hint; the last good render stays', () => {
  const { rerender } = render(<App live={listing()} />);
  fireEvent.click(screen.getByRole('button', { name: 'ContactSheet' }));
  rerender(<App live={error()} />);
  const alert = screen.getByRole('alert');
  expect(alert.textContent).toContain('screens/ListingDetail.dac:7:3');
  expect(alert.textContent).toContain('DAC002');
  expect(alert.textContent).toContain('Unknown component "Bogus".');
  expect(alert.textContent).toContain('Hint: Check the spelling.');
  expect(
    screen.getByTestId('viewport').querySelector('[data-id^="ContactSheet:"]'),
  ).not.toBeNull();

  rerender(<App live={listing()} />);
  expect(screen.queryByRole('alert')).toBeNull();
});

test('screen, profile, state and theme survive a recompile and a reload', () => {
  const { rerender, unmount } = render(<App live={listing()} />);
  fireEvent.click(screen.getByRole('button', { name: 'ContactSheet' }));
  fireEvent.change(screen.getByRole('combobox', { name: /Profile/ }), {
    target: { value: 'android/compact' },
  });
  fireEvent.change(screen.getByRole('combobox', { name: 'Theme' }), {
    target: { value: 'dark' },
  });
  const states = screen.queryByRole('combobox', { name: 'State' });
  if (states) {
    const name = [...states.querySelectorAll('option')].find(
      (o) => o.value !== 'default',
    )!.value;
    fireEvent.change(states, { target: { value: name } });
  }
  const hash = window.location.hash;
  expect(hash).toContain('screen=ContactSheet');

  act(() => rerender(<App live={{ ...listing(), compiledAt: 1 }} />));
  expect(window.location.hash).toBe(hash);
  expect(screen.getByTestId('viewport').style.width).toBe('360px');

  unmount();
  render(<App live={listing()} />);
  expect(window.location.hash).toBe(hash);
  expect(screen.getByTestId('viewport').style.width).toBe('360px');
  expect(
    (screen.getByRole('combobox', { name: 'Theme' }) as HTMLSelectElement)
      .value,
  ).toBe('dark');
});

test('state picker and device frames expose listing states and all targets', () => {
  render(<App live={listing()} />);
  fireEvent.click(screen.getByRole('button', { name: 'ListingDetail' }));
  const statePicker = screen.getByRole('combobox', { name: 'State' });
  expect(
    [...statePicker.querySelectorAll('option')].map((o) => o.value),
  ).toContain('saved');
  fireEvent.change(statePicker, { target: { value: 'saved' } });
  const profilePicker = screen.getByRole('combobox', { name: 'Profile' });
  fireEvent.change(profilePicker, { target: { value: 'all' } });
  expect(screen.getAllByTestId('device-frame')).toHaveLength(3);
  expect(window.location.hash).toContain('profile=all');
  expect(
    screen
      .getAllByTestId('viewport')
      .some((view) => view.style.paddingTop === '59px'),
  ).toBe(true);
  fireEvent.change(screen.getByRole('combobox', { name: 'Zoom' }), {
    target: { value: '0.5' },
  });
  expect(window.location.hash).toContain('zoom=0.5');
});

test('view picker reaches only the current screen family and selects variants', () => {
  render(<App live={listing()} />);
  fireEvent.click(screen.getByRole('button', { name: 'ListingDetail' }));
  const picker = screen.getByRole('combobox', { name: 'State' });
  expect([...picker.querySelectorAll('option')].map((o) => o.value)).toEqual([
    'default',
    'saved',
    'screen:ListingDetail.empty',
  ]);
  fireEvent.change(picker, { target: { value: 'screen:ListingDetail.empty' } });
  expect(window.location.hash).toContain('screen=ListingDetail.empty');
  expect(screen.getByTestId('viewport').dataset.screen).toBe(
    'ListingDetail.empty',
  );
  expect((picker as HTMLSelectElement).value).toBe(
    'screen:ListingDetail.empty',
  );
});

test('frames draw platform chrome, preserve state/theme across all devices, and scale without clipping', () => {
  render(<App live={listing()} />);
  fireEvent.click(screen.getByRole('button', { name: 'ListingDetail' }));
  fireEvent.change(screen.getByRole('combobox', { name: 'State' }), {
    target: { value: 'saved' },
  });
  fireEvent.change(screen.getByRole('combobox', { name: 'Theme' }), {
    target: { value: 'dark' },
  });
  fireEvent.change(screen.getByRole('combobox', { name: 'Profile' }), {
    target: { value: 'all' },
  });
  expect(screen.getAllByRole('group')).toHaveLength(3);
  expect(
    screen
      .getAllByTestId('viewport')
      .every((view) => view.dataset.state === 'saved'),
  ).toBe(true);
  expect(
    screen
      .getAllByTestId('viewport')
      .every(
        (view) => view.style.getPropertyValue('--dac-color-background') !== '',
      ),
  ).toBe(true);
  expect(screen.getAllByTestId('status-bar')).toHaveLength(2);
  const indicator = screen.getAllByTestId('home-indicator');
  expect(indicator).toHaveLength(1);
  expect(indicator[0]!.style.bottom).toBe('0px');
  expect(screen.getAllByTestId('browser-chrome')).toHaveLength(1);
  fireEvent.change(screen.getByRole('combobox', { name: 'Zoom' }), {
    target: { value: '0.5' },
  });
  const web = screen
    .getAllByTestId('device-frame')
    .find((frame) => frame.getAttribute('data-platform') === 'web');
  expect(web).toBeDefined();
  expect(
    web!.querySelector('[data-testid="screen-scale"]')!.getAttribute('style'),
  ).toContain('width: 720px');
});

test('all-device overlays use one dialog and profile per target', () => {
  render(<App live={listing()} />);
  fireEvent.click(screen.getByRole('button', { name: 'ListingDetail' }));
  fireEvent.change(screen.getByRole('combobox', { name: 'Profile' }), {
    target: { value: 'all' },
  });
  const opener = screen
    .getAllByTestId('viewport')[0]!
    .querySelector('[data-id="ListingDetail:Stack[1]/Button[1]"]')!;
  fireEvent.click(opener);
  expect(screen.getAllByRole('dialog')).toHaveLength(3);
  const dialogLabels = screen
    .getAllByRole('dialog')
    .map((dialog) => dialog.getAttribute('aria-label'))
    .sort();
  expect(dialogLabels).toEqual([
    'ContactSheet on android/compact',
    'ContactSheet on ios/iphone-15',
    'ContactSheet on web/desktop',
  ]);
  expect(
    screen
      .getAllByRole('dialog')
      .every(
        (dialog) =>
          dialog.querySelector('[data-screen="ContactSheet"]') !== null,
      ),
  ).toBe(true);
});

test('bad device, zoom, and state hashes fall back safely and single targets hide All devices', () => {
  window.history.replaceState(
    null,
    '',
    '#screen=ContactSheet&profile=nope&zoom=3&state=nope',
  );
  const project = {
    ...listingProject,
    screens: listingProject.screens.map((candidate) =>
      candidate.name === 'ContactSheet'
        ? { ...candidate, targets: ['android/compact'] }
        : candidate,
    ),
  };
  render(
    <App live={{ project, diagnostics: [], stale: false, compiledAt: 0 }} />,
  );
  expect(screen.getByTestId('viewport').dataset.profile).toBe(
    'android/compact',
  );
  expect(
    (screen.getByRole('combobox', { name: 'Zoom' }) as HTMLSelectElement).value,
  ).toBe('1');
  expect(
    screen.getByRole('combobox', { name: 'Profile' }).textContent,
  ).not.toContain('All devices');
});

test('marksFor maps additions, removals, moves and changed records by side', () => {
  const changes = [
    { kind: 'element-added', elementId: 'after' },
    { kind: 'element-removed', elementId: 'removed' },
    {
      kind: 'element-moved',
      elementId: 'after-move',
      beforeElementId: 'before-move',
    },
    { kind: 'prop-changed', elementId: 'changed' },
    {
      kind: 'element-moved',
      elementId: 'changed',
      beforeElementId: 'before-move-2',
    },
  ].map((change) => ({
    screen: 'ListingDetail',
    path: '',
    ...change,
  })) as Change[];
  expect(marksFor(changes, false)).toEqual(
    new Map([
      ['after', 'added'],
      ['removed', 'removed'],
      ['after-move', 'moved'],
      ['changed', 'moved'],
    ]),
  );
  expect(marksFor(changes, true)).toEqual(
    new Map([
      ['removed', 'removed'],
      ['before-move', 'moved'],
      ['before-move-2', 'moved'],
    ]),
  );
});

test('history panel renders entries, disables broken commits, and selects a comparison', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      Promise.resolve(
        url.includes('/history')
          ? {
              ok: true,
              json: () =>
                Promise.resolve({
                  available: true,
                  entries: [
                    {
                      hash: 'commit',
                      short: 'commit',
                      date: '2026-01-01',
                      author: 'A',
                      subject: 'Changed screen',
                      compiles: true,
                      summary: ['changed Text'],
                      parent: 'parent',
                    },
                    {
                      hash: 'broken',
                      short: 'broken',
                      date: '2026-01-02',
                      author: 'A',
                      subject: 'Broken',
                      compiles: false,
                      summary: [],
                    },
                  ],
                }),
            }
          : {
              ok: true,
              json: () =>
                Promise.resolve({
                  before: listingProject,
                  after: listingProject,
                  changes: [],
                  text: '',
                }),
            },
      ),
    ),
  );
  render(<App live={listing()} />);
  await waitFor(() =>
    expect(screen.getByText('Changed screen')).not.toBeNull(),
  );
  expect(
    (screen.getByRole('button', { name: /Broken/ }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: /Changed screen/ }));
  expect(window.location.hash).toContain('before=parent');
  expect(window.location.hash).toContain('after=commit');
});

const respond = (routes: Record<string, unknown>) =>
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      const key = Object.keys(routes).find((k) => url.includes(k));
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(key ? routes[key] : {}),
      });
    }),
  );

const dirtyDiff = (screenName: string) => ({
  before: { ...listingProject, screens: [] },
  after: listingProject,
  changes: [
    {
      kind: 'screen-added',
      screen: screenName,
      path: screenName,
      elementId: null,
    },
  ],
  text: '',
});

const tick = () => act(() => new Promise((r) => setTimeout(r, 0)));

test('uncommitted changes never replace the live preview on load', async () => {
  respond({
    '/history': { available: true, entries: [] },
    '/diff': dirtyDiff('ListingDetail'),
  });
  window.history.replaceState(null, '', '#screen=ListingDetail');
  render(<App live={listing()} />);
  await tick();
  expect(screen.getAllByTestId('device-frame')).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Close comparison' })).toBeNull();
});

const addedScreen = () => {
  const after = listingProject;
  respond({
    '/history': { available: true, entries: [] },
    '/diff': { ...dirtyDiff('ListingDetail'), after },
  });
  window.history.replaceState(
    null,
    '',
    '#screen=ListingDetail&before=ROOT&after=abc',
  );
};

test('a screen missing from the before revision shows an empty before frame and a close button', async () => {
  addedScreen();
  render(<App live={listing()} />);
  await screen.findByRole('button', { name: 'Close comparison' });
  expect(screen.getByText(/did not exist/)).not.toBeNull();
  expect(screen.getAllByTestId('device-frame')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Close comparison' }));
  expect(window.location.hash).not.toContain('before=');
});

test('picking a screen in the sidebar exits comparison', async () => {
  addedScreen();
  render(<App live={listing()} />);
  await screen.findByRole('button', { name: 'Close comparison' });
  fireEvent.click(screen.getByRole('button', { name: 'ContactSheet' }));
  expect(window.location.hash).not.toContain('before=');
  expect(window.location.hash).not.toContain('after=');
  expect(screen.queryByRole('button', { name: 'Close comparison' })).toBeNull();
});

test('the profile selector does not depend on git', async () => {
  respond({ '/history': { available: false, entries: [] } });
  render(<App live={listing()} />);
  await tick();
  expect(screen.getByRole('combobox', { name: 'Profile' })).not.toBeNull();
});

test('state picker has no base-screen option and default returns from a variant', () => {
  window.history.replaceState(null, '', '#screen=ListingDetail.empty');
  render(<App live={listing()} />);
  const picker = screen.getByRole('combobox', { name: 'State' });
  const values = [...picker.querySelectorAll('option')].map((o) => o.value);
  expect(values).not.toContain('screen:ListingDetail');
  expect(values).toContain('screen:ListingDetail.empty');
  fireEvent.change(picker, { target: { value: 'default' } });
  expect(screen.getByTestId('viewport').dataset.screen).toBe('ListingDetail');
});

test('comparison change list is readable text and a clean tree says no changes', async () => {
  const changes = [
    {
      kind: 'element-added',
      screen: 'ListingDetail',
      path: 'ListingDetail:Stack[1]/Text[2]',
      elementId: 'ListingDetail:Stack[1]/Text[2]',
      after: { big: { nested: 'x'.repeat(40) } },
    },
  ];
  respond({
    '/history': { available: true, entries: [] },
    '/diff': {
      before: listingProject,
      after: listingProject,
      changes,
      text: '',
    },
  });
  window.history.replaceState(
    null,
    '',
    '#screen=ListingDetail&before=HEAD&after=WORKTREE',
  );
  const { unmount } = render(<App live={listing()} />);
  const item = await screen.findByText(/added Text\[2\] in/);
  expect(item.textContent).not.toContain('{');
  unmount();

  respond({
    '/history': { available: true, entries: [] },
    '/diff': {
      before: listingProject,
      after: listingProject,
      changes: [],
      text: '',
    },
  });
  render(<App live={listing()} />);
  expect(await screen.findByText('No changes')).not.toBeNull();
  expect(screen.getByText('Before')).not.toBeNull();
  expect(screen.getByText('After')).not.toBeNull();
});

test('Rasoi dark mode darkens the screen from surface tokens', () => {
  render(<App live={rasoi()} />);
  expect(screen.getAllByTestId('viewport')[0]!.style.background).toContain(
    '--dac-color-surface',
  );
  fireEvent.change(screen.getByRole('combobox', { name: 'Theme' }), {
    target: { value: 'dark' },
  });
  const vp = screen.getAllByTestId('viewport')[0]!;
  expect(vp.style.getPropertyValue('--dac-color-surface')).toBe('#17130F');
  const scale = vp.closest('[data-testid="screen-scale"]')!
    .firstElementChild as HTMLElement;
  expect(scale.style.getPropertyValue('--dac-color-surface')).toBe('#17130F');
  expect(scale.style.background).toContain('--dac-color-surface');
});

test('a compile-failure diff response shows the diagnostic and Close restores the live preview', async () => {
  respond({
    '/history': { available: true, entries: [] },
    '/diff': {
      before: { ok: true, project: listingProject },
      after: {
        ok: false,
        diagnostics: [{ message: 'Unknown component "Bogus".' }],
      },
      changes: [],
      text: '',
      error: 'Unknown component "Bogus".',
    },
  });
  window.history.replaceState(
    null,
    '',
    '#screen=ListingDetail&before=HEAD&after=WORKTREE',
  );
  render(<App live={listing()} />);
  expect(await screen.findByText(/Unknown component "Bogus"/)).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Close comparison' }));
  expect(window.location.hash).not.toContain('before=');
  expect(screen.getAllByTestId('device-frame')).toHaveLength(1);
});

test.each(['non-OK', 'rejected'])(
  'a %s diff request still offers Close',
  async (failure) => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        String(url).includes('/diff')
          ? failure === 'rejected'
            ? Promise.reject(new Error('offline'))
            : Promise.resolve({ ok: false, json: async () => ({}) })
          : Promise.resolve({
              ok: true,
              json: async () => ({ available: true, entries: [] }),
            }),
      ),
    );
    window.history.replaceState(
      null,
      '',
      '#screen=ListingDetail&before=HEAD&after=WORKTREE',
    );
    render(<App live={listing()} />);
    expect(
      await screen.findByText('Could not compare these revisions.'),
    ).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close comparison' }));
    expect(window.location.hash).not.toContain('before=');
    expect(screen.getAllByTestId('device-frame')).toHaveLength(1);
  },
);

test('listing dark placeholders use a legible text colour', () => {
  render(<App live={listing()} />);
  fireEvent.change(screen.getByRole('combobox', { name: 'Theme' }), {
    target: { value: 'dark' },
  });
  const vp = screen.getAllByTestId('viewport')[0]!;
  const scale = vp.closest('[data-testid="screen-scale"]')!
    .firstElementChild as HTMLElement;
  expect(scale.style.getPropertyValue('--dac-text-fallback')).toBe('#c9d1dc');
  const placeholder = vp.querySelector<HTMLElement>('[data-component]')!;
  expect(getComputedStyle(placeholder).color).toBe('rgb(201, 209, 220)');
});

test.each([
  [
    'semantic',
    true,
    'rgb(17, 34, 51)',
    'rgb(68, 85, 102)',
    'rgb(119, 136, 153)',
  ],
  [
    'surface',
    false,
    'rgb(170, 187, 204)',
    'rgb(221, 238, 255)',
    'rgb(18, 52, 86)',
  ],
])(
  '%s token roles control dark placeholders',
  (_name, semantic, background, text, border) => {
    const live = listing();
    const roles = {
      surface: '#aabbcc',
      onSurface: '#ddeeff',
      outline: '#123456',
      ...(semantic
        ? { background: '#112233', foreground: '#445566', border: '#778899' }
        : {}),
    };
    const color = (hex: string) => ({
      colorSpace: 'srgb' as const,
      components: [0, 0, 0] as [number, number, number],
      hex,
    });
    live.project!.tokens = [
      ...live.project!.tokens!.filter(
        (t) =>
          ![
            'background',
            'foreground',
            'border',
            'surface',
            'onSurface',
            'outline',
          ].includes(t.path.split('.').at(-1)!),
      ),
      ...Object.entries(roles).map(([role, value]) => ({
        path: `color.${role}`,
        type: 'color' as const,
        values: { light: color('#ffffff'), dark: color(value) },
      })),
    ];
    render(<App live={live} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Theme' }), {
      target: { value: 'dark' },
    });
    const vp = screen.getAllByTestId('viewport')[0]!;
    const placeholder = vp.querySelector<HTMLElement>('[data-component]')!;
    expect(getComputedStyle(vp).backgroundColor).toBe(background);
    expect(getComputedStyle(placeholder).color).toBe(text);
    expect(getComputedStyle(placeholder).borderTopColor).toBe(border);
  },
);
