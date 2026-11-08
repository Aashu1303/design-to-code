import type { Block } from '../parser/ast.js';
import type { Diagnostic } from '../diagnostics.js';
import type {
  Element,
  Interaction,
  Override,
  Property as IRProperty,
} from '../ir/index.js';
import { astValue } from './templates.js';
import { diagnostic } from './diagnostics.js';
import { lowerInteraction } from './syntax.js';
import type { CompileFile } from './types.js';

function elementById(elements: Element[], id: string): Element | undefined {
  for (const element of elements) {
    if (element.id === id) return element;
    const nested = elementById(element.children, id);
    if (nested) return nested;
  }
}

function replaceElement(
  elements: Element[],
  id: string,
  replacement: Element,
): Element[] {
  return elements.map((element) =>
    element.id === id
      ? replacement
      : {
          ...element,
          children: replaceElement(element.children, id, replacement),
        },
  );
}

export function lowerOverrides(
  groups: Block[],
  screenBase: string,
  initialElements: Element[],
  files: CompileFile[],
  diagnostics: Diagnostic[],
  missingCode = 'DAC011',
  missingVariant?: string,
  expectedTypeFor: (
    type: string,
    property: string,
  ) => string | undefined = () => undefined,
  rematerialize?: (
    original: Element,
    overrideProps: Record<string, IRProperty>,
    overrideInteractions: Interaction[],
  ) => Element,
  resolveValue: typeof astValue = astValue,
  propertyNames: (type: string) => Iterable<string> = () => [],
): {
  overrides: Override[];
  effects: { target: string; element: Element }[];
  elements: Element[];
} {
  const overrides: Override[] = [];
  const effects: { target: string; element: Element }[] = [];
  let elements = initialElements;
  const used = new Set<string>();
  for (const group of groups) {
    if (!group.name) continue;
    const target = `${screenBase}:${group.name.text}`;
    const source =
      files.find((file) => file.path === group.name!.range.file) ?? files[0];
    const previous = used.has(target);
    used.add(target);
    if (previous && source)
      diagnostics.push(
        diagnostic(
          source,
          group.name.range,
          'DAC043',
          `The id ${group.name.text} is targeted more than once in this block.`,
          'Keep one override group for this id.',
        ),
      );
    const original = elementById(elements, target);
    if (!original) {
      if (source)
        diagnostics.push(
          diagnostic(
            source,
            group.name.range,
            missingCode,
            missingVariant
              ? `State inherited by ${missingVariant} needs id ${group.name.text}, which its replacement tree lacks.`
              : `Cannot find an element with explicit id ${group.name.text} on screen ${screenBase}.`,
            'Target an id: pin written on this screen.',
          ),
        );
      continue;
    }
    const overrideProps: Record<string, IRProperty> = {};
    const overrideInteractions: Interaction[] = [];
    for (const node of group.body) {
      if (node.kind === 'property') {
        if (node.name.text === 'id') {
          if (source)
            diagnostics.push(
              diagnostic(
                source,
                node.name.range,
                'DAC044',
                'An id cannot be changed in a state or screen variant.',
                'Remove id from this override group.',
              ),
            );
          continue;
        }
        if (
          node.name.text !== 'empty' &&
          !expectedTypeFor(original.type, node.name.text)
        ) {
          if (source)
            diagnostics.push(
              diagnostic(
                source,
                node.name.range,
                'DAC005',
                `${original.type} has no property named ${node.name.text}.`,
                'Use a property declared for this element.',
                propertyNames(original.type),
              ),
            );
          continue;
        }
        overrideProps[node.name.text] = {
          value: resolveValue(
            node.value,
            expectedTypeFor(original.type, node.name.text),
          ) as IRProperty['value'],
          from: 'override',
          span: node.range,
        };
      } else {
        const interaction = lowerInteraction(node);
        if (interaction) overrideInteractions.push(interaction);
      }
    }
    const patched: Element = rematerialize
      ? rematerialize(original, overrideProps, overrideInteractions)
      : {
          ...original,
          props: { ...original.props, ...overrideProps },
          interactions: [
            ...original.interactions.filter(
              (current) =>
                !overrideInteractions.some(
                  (next) =>
                    next.trigger === current.trigger &&
                    next.part === current.part,
                ),
            ),
            ...overrideInteractions,
          ],
        };
    overrides.push({
      target,
      props: overrideProps,
      interactions: overrideInteractions,
      span: group.range,
    });
    effects.push({ target, element: patched });
    elements = replaceElement(elements, target, patched);
  }
  return { overrides, effects, elements };
}
