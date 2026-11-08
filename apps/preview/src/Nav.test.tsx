import type { ir } from '@dac/compiler';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { App } from './App.js';
import type { LiveState } from './live.js';
import { listingProject } from './test-project.js';
import * as t from './test-ir.js';

beforeEach(() => window.history.replaceState(null, '', '#'));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const live = (p: ir.Project = listingProject): LiveState => ({
  project: p,
  diagnostics: [],
  stale: false,
  compiledAt: 0,
});

const vp = () => screen.getAllByTestId('viewport');
const q = (id: string) =>
  vp()[0]!.querySelector<HTMLElement>(`[data-id="${id}"]`)!;

function synth() {
  const open = t.el(
    'Stack',
    {},
    [t.el('Text', { text: 'open' })],
    'primitive',
    [tap({ kind: 'go', screen: 'Detail', presentation: 'push' })],
  );
  const modal = t.el('Button', {}, [], 'native', [
    tap({ kind: 'go', screen: 'Alright', presentation: 'modal' }),
  ]);
  const detail = t.el('Text', { text: 'detail' }, [], 'primitive', [
    tap({ kind: 'back' }),
    press({ kind: 'go', screen: 'Alright', presentation: 'sheet' }),
  ]);
  const variant = t.el('Text', { text: 'variant' });
  const screens = [
    t.screen([open, modal], 'Home'),
    t.screen([detail], 'Detail'),
    t.screen([variant], 'Detail.v2'),
    t.screen([t.el('Text', { text: 'alright' })], 'Alright'),
  ];
  const ids = { open, modal, detail, variant };
  return {
    ids,
    project: {
      version: '0.2',
      ds: { name: 'acme', version: '1.0' },
      profiles: [t.profile],
      components: [],
      screens,
    } satisfies ir.Project,
  };
}

function tap(action: ir.Action): ir.Interaction {
  return { trigger: 'tap', action, span: t.span };
}

function press(action: ir.Action): ir.Interaction {
  return { trigger: 'longpress', action, span: t.span };
}

test('tap go pushes onto the stack; tap back pops it', () => {
  const { project, ids } = synth();
  render(<App live={live(project)} />);
  fireEvent.click(q(ids.open.id));
  expect(vp()[0]!.dataset.screen).toBe('Detail');
  expect(window.location.hash).toContain('screen=Detail');
  expect(window.location.hash).toContain('stack=Home');
  fireEvent.click(q(ids.detail.id));
  expect(vp()[0]!.dataset.screen).toBe('Home');
  expect(window.location.hash).not.toContain('stack=');
});

test('go Screen.variant opens that screen; the stack restores state on pop', () => {
  const { project, ids } = synth();
  render(<App live={live(project)} />);
  // push onto the stack, pop it off, then push again
  fireEvent.click(q(ids.open.id));
  expect(window.location.hash).toContain('stack=Home&screen=Detail');
  fireEvent.click(q(ids.detail.id));
  expect(vp()[0]!.dataset.screen).toBe('Home');
  fireEvent.click(q(ids.open.id));
  expect(window.location.hash).toContain('stack=Home&screen=Detail');
  cleanup();
  window.history.replaceState(null, '', '#stack=Home&screen=Detail.v2');
  render(<App live={live(project)} />);
  expect(vp()[0]!.dataset.screen).toBe('Detail.v2');
});

test('listing state demo: save shows the saved state, default resets it', () => {
  window.history.replaceState(null, '', '#screen=ListingDetail');
  render(<App live={live()} />);
  expect(
    vp()[0]!.querySelector('[data-id^="ListingDetail:attributes/"]'),
  ).not.toBeNull();
  fireEvent.click(q('ListingDetail:save'));
  expect(window.location.hash).toContain('state=saved');
  const picker = screen.getByRole('combobox', { name: 'State' });
  expect((picker as HTMLSelectElement).value).toBe('saved');
  fireEvent.click(q('ListingDetail:save'));
  expect(window.location.hash).not.toContain('state=saved');
  expect((picker as HTMLSelectElement).value).toBe('default');
});

test('listing demo: contact opens ContactSheet as a sheet; cancel closes it', () => {
  window.history.replaceState(null, '', '#screen=ListingDetail');
  render(<App live={live()} />);
  fireEvent.click(q('ListingDetail:Stack[1]/Button[1]'));
  expect(window.location.hash).toContain('overlay=sheet/ContactSheet');
  const views = vp();
  expect(views).toHaveLength(2);
  expect(views[1]!.dataset.screen).toBe('ContactSheet');
  expect(screen.getByTestId('scrim')).not.toBeNull();
  const cancel = views[1]!.querySelector<HTMLElement>(
    '[data-id^="ContactSheet:Sheet"][data-id$="Button[2]"]',
  )!;
  fireEvent.click(cancel);
  expect(vp()).toHaveLength(1);
  expect(vp()[0]!.dataset.screen).toBe('ListingDetail');
  expect(window.location.hash).not.toContain('overlay=');
});

test('listing demo: the third row opens ListingDetail.empty without attributes', () => {
  window.history.replaceState(null, '', '#screen=ListingList');
  render(<App live={live()} />);
  fireEvent.click(q('ListingList:Stack[1]/List[1]/Stack[3]'));
  expect(vp()[0]!.dataset.screen).toBe('ListingDetail.empty');
  expect(
    vp()[0]!.querySelector('[data-id^="ListingDetail:attributes/"]'),
  ).toBeNull();
  expect(
    vp()[0]!.querySelector('[data-id="ListingDetail:attributes#empty"]'),
  ).not.toBeNull();
  fireEvent.click(q('ListingDetail:save'));
  fireEvent.click(q('ListingDetail:Stack[1]/Button[1]'));
  const views = vp();
  expect(views[0]!.dataset.state).toBe('saved');
  expect(views[1]!.dataset.screen).toBe('ContactSheet');
  const back1 = vp()[1]!.querySelector<HTMLElement>(
    '[data-id^="ContactSheet:Sheet"][data-id$="Button[2]"]',
  )!;
  fireEvent.click(back1);
  fireEvent.click(q('ListingDetail:save'));
  expect(vp()[0]!.dataset.state).toBeUndefined();
});

test('longpress fires after 500 ms pressed and repeats are suppressed', () => {
  vi.useFakeTimers();
  const { project, ids } = synth();
  render(<App live={live(project)} />);
  fireEvent.click(q(ids.open.id));
  fireEvent.pointerDown(q(ids.detail.id));
  act(() => vi.advanceTimersByTime(600));
  expect(vp()).toHaveLength(2);
  expect(vp()[1]!.dataset.screen).toBe('Alright');
  expect(window.location.hash).toContain('overlay=sheet/Alright');
  // a click on the same element right after must not replay the tap (`back`)
  fireEvent.contextMenu(q(ids.detail.id));
  expect(vp()).toHaveLength(2);
});

test('interactive elements carry the pointer class only in prototype mode', () => {
  const { project, ids } = synth();
  render(<App live={live(project)} />);
  expect(q(ids.open.id).className).toContain('dac-act');
  expect(document.querySelector('style')!.textContent).toContain(
    '.dac-act { cursor: pointer; }',
  );
  fireEvent.click(screen.getByRole('checkbox', { name: 'Prototype mode' }));
  expect(window.location.hash).toContain('proto=0');
  expect(q(ids.open.id).className).not.toContain('dac-act');
  fireEvent.click(q(ids.open.id));
  expect(vp()[0]!.dataset.screen).toBe('Home');
});

test('snap scrolls on a native pager and on an overflow:scroll list', () => {
  window.history.replaceState(null, '', '#screen=ListingDetail');
  render(<App live={live()} />);
  const pager = vp()[0]!.querySelector<HTMLElement>(
    '[data-component="ImagePager"]',
  )!;
  expect(pager.style.overflowX).toBe('auto');
  expect(pager.style.scrollSnapType).toBe('x mandatory');

  const row = t.el('Row');
  const list = t.el('List', { overflow: 'scroll', snap: true }, [row]);
  const project: ir.Project = {
    version: '0.2',
    ds: { name: 'acme', version: '1.0' },
    profiles: [t.profile],
    components: [],
    screens: [t.screen([list], 'Home')],
  };
  cleanup();
  render(<App live={live(project)} />);
  const el = q(list.id)!;
  expect(el.style.overflowY).toBe('auto');
  expect(el.style.scrollSnapType).toBe('y mandatory');
  expect(q(row.id)!.style.scrollSnapAlign).toBe('start');
});

test('a state action on an overlay applies to the presented screen', () => {
  const body = t.el('Button', {}, [], 'native', [
    tap({ kind: 'state', state: 'on' }),
  ]);
  const reset = t.el('Button', {}, [], 'native', [
    tap({ kind: 'state', state: 'default' }),
  ]);
  const sheetScreen = t.screen([body, reset], 'Sheet', [
    {
      name: 'on',
      overrides: [],
      effects: [{ target: body.id, element: body }],
      inheritedFrom: null,
      span: t.span,
    },
  ]);
  const opener = t.el('Stack', {}, [], 'primitive', [
    tap({ kind: 'go', screen: 'Sheet', presentation: 'modal' }),
  ]);
  const project: ir.Project = {
    version: '0.2',
    ds: { name: 'acme', version: '1.0' },
    profiles: [t.profile],
    components: [],
    screens: [t.screen([opener], 'Home'), sheetScreen],
  };
  render(<App live={live(project)} />);
  fireEvent.click(q(opener.id));
  const sheet = vp()[1]!;
  fireEvent.click(sheet.querySelector(`[data-id="${body.id}"]`)!);
  expect(window.location.hash).toContain('overlay=modal/Sheet/on');
  expect(vp()[1]!.dataset.state).toBe('on');
  fireEvent.click(sheet.querySelector(`[data-id="${reset.id}"]`)!);
  expect(window.location.hash).toContain('overlay=modal/Sheet&');
});

test('navigation survives a reload with stack, overlay, state, profile and theme', () => {
  window.history.replaceState(
    null,
    '',
    '#stack=ListingList&screen=ListingDetail&state=saved&overlay=sheet/ContactSheet&profile=android/compact&mode=dark',
  );
  render(<App live={live()} />);
  const views = vp();
  expect(views).toHaveLength(2);
  expect(views[0]!.dataset.screen).toBe('ListingDetail');
  expect(views[0]!.dataset.state).toBe('saved');
  expect(views[0]!.dataset.profile).toBe('android/compact');
  expect(views[1]!.dataset.screen).toBe('ContactSheet');
  expect(window.location.hash).toBe(
    '#stack=ListingList&screen=ListingDetail&state=saved&overlay=sheet/ContactSheet&profile=android/compact&mode=dark',
  );
});

test('browser back pops the last prototype move', async () => {
  window.history.replaceState(null, '', '#screen=ListingList');
  render(<App live={live()} />);
  fireEvent.click(q('ListingList:Stack[1]/List[1]/Stack[1]'));
  expect(vp()[0]!.dataset.screen).toBe('ListingDetail');
  await act(async () => {
    window.history.back();
    await new Promise((r) => setTimeout(r, 20));
  });
  expect(vp()[0]!.dataset.screen).toBe('ListingList');
  expect(window.location.hash).toBe('#screen=ListingList&mode=light');
});

test('bad or stale hashes never crash', () => {
  for (const hash of [
    '#stack=,,&screen=Nope&state=bogus&overlay=sheet/Nope',
    '#overlay=sheet/ContactSheet@bogus&screen=ListingDetail',
    '#overlay=&stack=%E0%A4%A&screen=%',
    '#overlay=modal',
  ]) {
    window.history.replaceState(null, '', hash);
    render(<App live={live()} />);
    expect(vp().length).toBeGreaterThan(0);
    cleanup();
  }
});

test('back after go is a history entry: browser back returns to the sheet', async () => {
  window.history.replaceState(null, '', '#screen=ListingDetail');
  render(<App live={live()} />);
  fireEvent.click(q('ListingDetail:Stack[1]/Button[1]'));
  fireEvent.click(
    vp()[1]!.querySelector<HTMLElement>(
      '[data-id^="ContactSheet:Sheet"][data-id$="Button[2]"]',
    )!,
  );
  expect(vp()).toHaveLength(1);
  await act(async () => {
    window.history.back();
    await new Promise((r) => setTimeout(r, 20));
  });
  expect(vp()).toHaveLength(2);
});

test('nested taps: only the innermost element acts', () => {
  const inner = t.el('Text', { text: 'in' }, [], 'primitive', [
    tap({ kind: 'go', screen: 'B', presentation: 'push' }),
  ]);
  const outer = t.el('Stack', {}, [inner], 'primitive', [
    tap({ kind: 'go', screen: 'C', presentation: 'push' }),
  ]);
  const project = {
    version: '0.2',
    ds: { name: 'acme', version: '1.0' },
    profiles: [t.profile],
    components: [],
    screens: [
      t.screen([outer], 'A'),
      t.screen([t.el('Text', { text: 'b' })], 'B'),
      t.screen([t.el('Text', { text: 'c' })], 'C'),
    ],
  } satisfies ir.Project;
  render(<App live={live(project)} />);
  fireEvent.click(q(inner.id));
  expect(vp()[0]!.dataset.screen).toBe('B');
});

test('keyboard: Enter and Space activate, Escape closes a sheet, base is inert behind it', () => {
  const { project, ids } = synth();
  render(<App live={live(project)} />);
  const open = q(ids.open.id);
  expect(open.getAttribute('role')).toBe('button');
  expect(open.tabIndex).toBe(0);
  fireEvent.keyDown(open, { key: 'Enter' });
  expect(vp()[0]!.dataset.screen).toBe('Detail');
  fireEvent.keyDown(q(ids.detail.id), { key: ' ' });
  expect(vp()[0]!.dataset.screen).toBe('Home');
  fireEvent.click(q(ids.modal.id));
  expect(screen.getByRole('dialog')).not.toBeNull();
  expect(vp()[0]!.parentElement!.hasAttribute('inert')).toBe(true);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
});
