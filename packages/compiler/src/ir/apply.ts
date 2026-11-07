import type { Effect, Element, Screen } from './schema.js';

function replace(elements: Element[], effect: Effect): Element[] {
  return elements.map((el) =>
    el.id === effect.target
      ? effect.element
      : { ...el, children: replace(el.children, effect) },
  );
}

export function applyEffects(
  elements: Element[],
  effects: Effect[],
): Element[] {
  return effects.reduce(replace, elements);
}

export function applyState(screen: Screen, state: string): Element[] {
  if (state === 'default') return screen.elements;
  const found = screen.states.find((s) => s.name === state);
  if (!found) throw new Error(`screen ${screen.name} has no state "${state}"`);
  return applyEffects(screen.elements, found.effects);
}
