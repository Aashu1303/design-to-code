import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { type Element, type Project } from './index.js';
import { presentationOf } from './presentation.js';

const fixture = JSON.parse(
  readFileSync(
    new URL(
      '../../../../fixtures/listing/ir/ListingDetail.ir.json',
      import.meta.url,
    ),
    'utf8',
  ),
) as Project;

const mutate = (fn: (project: Project) => void) => {
  const project = structuredClone(fixture);
  fn(project);
  return project;
};

const destinationInteraction = (project: Project) => {
  for (const screen of project.screens) {
    const visit = (
      elements: Element[],
    ): Element['interactions'][number] | undefined => {
      for (const element of elements) {
        const interaction = element.interactions.find(
          ({ action }) =>
            action.kind === 'go' && action.screen === 'ContactSheet',
        );
        if (interaction) return interaction;
        const nested = visit(element.children);
        if (nested) return nested;
      }
      return undefined;
    };
    const interaction = visit(screen.elements);
    if (interaction) return interaction;
  }
  throw new Error('ContactSheet interaction not found');
};

test('reports sheet and modal destinations', () => {
  expect(presentationOf(fixture, 'ContactSheet')).toBe('sheet');
  expect(
    presentationOf(
      mutate((project) => {
        destinationInteraction(project).action = {
          kind: 'go',
          screen: 'ContactSheet',
          presentation: 'modal',
        };
      }),
      'ContactSheet',
    ),
  ).toBe('modal');
});

test.each(['before', 'after'] as const)(
  'a push %s a sheet makes the screen a full screen',
  (order) => {
    expect(
      presentationOf(
        mutate((project) => {
          const sheet = destinationInteraction(project);
          const push = structuredClone(sheet);
          push.action = {
            kind: 'go',
            screen: 'ContactSheet',
            presentation: 'push',
          };
          const roots = project.screens.flatMap((screen) => screen.elements);
          const host = order === 'before' ? roots[0]! : roots.at(-1)!;
          if (order === 'before') host.interactions.unshift(push);
          else host.interactions.push(push);
        }),
        'ContactSheet',
      ),
    ).toBeUndefined();
  },
);

test('reports no incoming go as a full screen', () => {
  expect(presentationOf(fixture, 'ListingList')).toBeUndefined();
});
