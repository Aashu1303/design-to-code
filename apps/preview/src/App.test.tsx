import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';

import { App } from './App.js';
import { bundled } from './sources.js';

afterEach(cleanup);

test('loads the listing IR, lists its screens and renders the picked one', () => {
  const listing = bundled.find((s) => s.name.includes('fixtures/listing/'))!;
  render(<App sources={[listing]} />);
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

test('invalid IR is reported, not rendered', () => {
  render(<App sources={[{ name: 'bad', ir: { version: '9' }, tokens: [] }]} />);
  expect(screen.getByRole('alert').textContent).toContain('Invalid IR');
  expect(screen.queryByTestId('viewport')).toBeNull();
});

test('structurally valid IR with a bad reference is reported, not rendered', () => {
  const listing = bundled.find((s) => s.name.includes('fixtures/listing/'))!;
  const ir = structuredClone(listing.ir) as {
    screens: { targets: string[] }[];
  };
  ir.screens[0]!.targets = ['ios/nope'];
  render(<App sources={[{ ...listing, ir }]} />);
  expect(screen.getByRole('alert').textContent).toContain(
    'unknown profile "ios/nope"',
  );
  expect(screen.queryByTestId('viewport')).toBeNull();
});
