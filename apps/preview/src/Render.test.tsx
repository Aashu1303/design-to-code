import { cleanup, render, screen as dom } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';

import { Screen } from './Render.js';
import { el, profile, screen } from './test-ir.js';
import { listingProject } from './test-project.js';
import { themeFromTokens } from './tokens.js';

afterEach(cleanup);

const theme = themeFromTokens(listingProject.tokens);
const byId = (c: HTMLElement, type: string) =>
  c.querySelector<HTMLElement>(`[data-primitive="${type}"]`)!;

test('a primitives-only screen renders the expected flex styles', () => {
  const s = screen([
    el(
      'Stack',
      { gap: { token: 'md' }, padding: { token: 'lg' }, align: 'center' },
      [
        el('Row', { justify: 'between', width: 'fill' }, [
          el('Stack', { width: 'fill' }),
          el('Space', { size: { token: 'sm' } }),
        ]),
        el('List', { overflow: 'scroll', divider: true }, [
          el('Row'),
          el('Row'),
          el('Row'),
        ]),
      ],
    ),
  ]);
  const { container } = render(
    <Screen screen={s} profile={profile} theme={theme} />,
  );
  const stack = byId(container, 'Stack');
  expect(stack.style.display).toBe('flex');
  expect(stack.style.flexDirection).toBe('column');
  expect(stack.style.gap).toBe('var(--dac-spacing-md)');
  expect(stack.style.padding).toBe('var(--dac-spacing-lg)');
  expect(stack.style.alignItems).toBe('center');

  const row = byId(container, 'Row');
  expect(row.style.flexDirection).toBe('row');
  expect(row.style.justifyContent).toBe('space-between');
  expect(row.style.alignSelf).toBe('stretch');

  const inner = row.querySelector<HTMLElement>('[data-primitive="Stack"]')!;
  expect(inner.style.flexGrow).toBe('1');
  expect(byId(container, 'Space').style.width).toBe('var(--dac-spacing-sm)');

  const list = byId(container, 'List');
  expect(list.style.overflowY).toBe('auto');
  expect(list.querySelectorAll('[role="separator"]')).toHaveLength(2);
});

test('the viewport takes the profile size and safe areas, with theme vars', () => {
  render(<Screen screen={screen([])} profile={profile} theme={theme} />);
  const vp = dom.getByTestId('viewport');
  expect(vp.style.width).toBe('393px');
  expect(vp.style.height).toBe('852px');
  expect(vp.style.paddingTop).toBe('59px');
  expect(vp.style.paddingBottom).toBe('34px');
  expect(vp.style.getPropertyValue('--dac-spacing-md')).toBe('16px');
});

test('a token change re-themes the rendered screen', () => {
  const edited = themeFromTokens(
    listingProject.tokens!.map((t) =>
      t.path === 'spacing.md'
        ? {
            ...t,
            values: { ...t.values, light: { value: 20, unit: 'px' as const } },
          }
        : t,
    ),
  );
  render(<Screen screen={screen([])} profile={profile} theme={edited} />);
  expect(
    dom.getByTestId('viewport').style.getPropertyValue('--dac-spacing-md'),
  ).toBe('20px');
});

test('DS components are labelled placeholders that keep their children', () => {
  const card = el('HostCard', { name: { kind: 'string', value: 'Maya' } }, [
    el('Row', {}, [el('Text')]),
  ]);
  const { container } = render(
    <Screen screen={screen([card])} profile={profile} theme={theme} />,
  );
  const box = container.querySelector<HTMLElement>(
    '[data-component="HostCard"]',
  )!;
  expect(box.textContent).toContain('HostCard "Maya"');
  expect(
    box.querySelector('[data-primitive="Row"] [data-component="Text"]'),
  ).not.toBeNull();
});

test('an empty List shows its empty component', () => {
  const list = el('List', {
    empty: {
      kind: 'component',
      component: 'EmptyState',
      variant: null,
      element: el('EmptyState'),
    },
  });
  const { container } = render(
    <Screen screen={screen([list])} profile={profile} theme={theme} />,
  );
  expect(
    container.querySelector('[data-component="EmptyState"]'),
  ).not.toBeNull();
});

test('hug survives the screen root and stretched parents; fill still stretches', () => {
  const s = screen([
    el('Row', { width: 'hug' }, [el('Space', { size: { token: 'sm' } })]),
    el('Row', { width: 'fill' }),
    el('Stack', { align: 'stretch' }, [
      el('Row'),
      el('Row', { width: 'fill' }),
      el('Card'),
    ]),
  ]);
  render(<Screen screen={s} profile={profile} theme={theme} />);
  const vp = dom.getByTestId('viewport');
  expect(vp.style.alignItems).toBe('flex-start');
  const [hugRoot, fillRoot, stack] = [...vp.children] as HTMLElement[];
  expect(hugRoot!.style.width).toBe('fit-content');
  expect(hugRoot!.style.alignSelf).toBe('');
  expect(fillRoot!.style.width).toBe('');
  expect(fillRoot!.style.alignSelf).toBe('stretch');

  expect(stack!.style.alignItems).toBe('stretch');
  const [hug, fill, card] = [...stack!.children] as HTMLElement[];
  expect(hug!.style.width).toBe('fit-content');
  expect(fill!.style.width).toBe('');
  expect(fill!.style.alignSelf).toBe('stretch');
  expect(card!.dataset.component).toBe('Card');
  expect(card!.style.alignSelf).toBe('stretch');
});

test('components span a column unless sized; in a Row they hug', () => {
  const s = screen([
    el('Card'),
    el('Card', { width: 'hug' }),
    el('Row', {}, [el('Card')]),
  ]);
  render(<Screen screen={s} profile={profile} theme={theme} />);
  const [spanning, hugged, row] = [
    ...dom.getByTestId('viewport').children,
  ] as HTMLElement[];
  expect(spanning!.style.alignSelf).toBe('stretch');
  expect(spanning!.style.width).toBe('');
  expect(hugged!.style.width).toBe('fit-content');
  const inRow = row!.children[0] as HTMLElement;
  expect(inRow.style.width).toBe('fit-content');
  expect(inRow.style.alignSelf).toBe('');
});

test('a presented sheet is full width, content height, anchored at the bottom', () => {
  const s = screen([el('Card')]);
  render(
    <Screen screen={s} profile={profile} theme={theme} presented="sheet" />,
  );
  const vp = dom.getByTestId('viewport');
  expect(vp.dataset.presented).toBe('sheet');
  expect(vp.style.width).toBe(`${profile.viewport.width}px`);
  expect(vp.style.height).toBe('');
  expect(vp.style.borderRadius).toBe('16px 16px 0px 0px');
});

test('List dividers span the cross axis with a fixed thickness', () => {
  const list = el('List', { divider: true }, [el('Row'), el('Row')]);
  const { container } = render(
    <Screen screen={screen([list])} profile={profile} theme={theme} />,
  );
  expect(byId(container, 'List').style.alignItems).toBe('flex-start');
  const sep = container.querySelector<HTMLElement>('[role="separator"]')!;
  expect(sep.style.alignSelf).toBe('stretch');
  expect(sep.style.flex).toBe('0 0 auto');
  expect(sep.style.borderTop).toMatch(/^1px solid /);
});

test('diff marks are attached to element ids and use the matching highlight', () => {
  const card = el('Card');
  render(
    <Screen
      screen={screen([card])}
      profile={profile}
      theme={theme}
      diff={new Map([[card.id, 'changed']])}
    />,
  );
  const rendered = dom
    .getByTestId('viewport')
    .querySelector<HTMLElement>(`[data-id="${card.id}"]`)!;
  expect(rendered.dataset.diff).toBe('changed');
  expect(rendered.style.outline).toContain('rgb(217, 119, 6)');
});
