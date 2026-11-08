import type { Element, Project } from './schema.js';

export type Presentation = 'sheet' | 'modal';

export function presentationOf(
  project: Project,
  name: string,
): Presentation | undefined {
  const found = new Set<string>();
  const walk = (elements: Element[]) => {
    for (const element of elements) {
      for (const { action } of element.interactions)
        if (action.kind === 'go' && action.screen === name)
          found.add(action.presentation);
      walk(element.children);
    }
  };
  for (const screen of project.screens) {
    walk(screen.elements);
    for (const state of screen.states)
      walk(state.effects.map((effect) => effect.element));
  }
  if (found.size !== 1) return undefined;
  const only = [...found][0];
  return only === 'sheet' || only === 'modal' ? only : undefined;
}
