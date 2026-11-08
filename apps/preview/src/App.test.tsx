import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'vitest';

import { App } from './App.js';
import type { LiveState } from './live.js';
import { listing } from './test-project.js';

beforeEach(() => window.history.replaceState(null, '', '#'));
afterEach(cleanup);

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
