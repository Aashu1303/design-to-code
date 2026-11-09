import type { Diagnostic, SourceRange } from '../diagnostics.js';
import type {
  Component,
  Element,
  Interaction,
  Property as IRProperty,
  TemplateElement,
  TemplateValue,
} from '../ir/index.js';
import type { CompileFile } from './types.js';
import { diagnostic } from './diagnostics.js';

export function expand(
  t: TemplateElement,
  components: Component[],
  roots: Map<string, TemplateElement>,
  id: string,
  screenBase: string,
): Element {
  return materialize(t, id, components, roots, undefined, {}, screenBase, true);
}

export function makeRematerializer(
  templates: Map<string, TemplateElement>,
  screenBase: string,
  components: Component[],
  roots: Map<string, TemplateElement>,
) {
  return (
    original: Element,
    overrideProps: Record<string, IRProperty>,
    overrideInteractions: Interaction[],
  ): Element => {
    const source = templates.get(original.id);
    if (!source)
      return {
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
    const props = { ...source.props };
    for (const [key, property] of Object.entries(overrideProps))
      props[key] = {
        value: property.value as TemplateValue,
        span: property.span,
      };
    const interactions = [
      ...source.interactions.filter(
        (current) =>
          !overrideInteractions.some(
            (next) =>
              next.trigger === current.trigger && next.part === current.part,
          ),
      ),
      ...overrideInteractions,
    ];
    const rebuilt = expand(
      { ...source, props, interactions },
      components,
      roots,
      original.id,
      screenBase,
    );
    return { ...rebuilt, props: { ...rebuilt.props, ...overrideProps } };
  };
}

export function resolveComponentInheritance(
  components: Component[],
  diagnostics: Diagnostic[],
  files: CompileFile[],
) {
  const byName = new Map(components.map((c) => [c.name, c]));
  for (const component of components) {
    if (!component.extends) continue;
    const base = byName.get(component.extends);
    if (!base) continue;
    if (base.extends) {
      const file =
        files.find((f) => f.path === component.span.file) ?? files[0];
      if (file)
        diagnostics.push(
          diagnostic(
            file,
            component.span,
            'DAC013',
            `${component.name} extends ${base.name}, which already extends ${base.extends}; extend the base component directly.`,
            `Replace ${base.name} with ${base.extends} after extends.`,
          ),
        );
      continue;
    }
    const ownProps = component.props;
    const inheritedProps: Component['props'] = base.props.map((p) => ({
      ...p,
      inheritedFrom: base.name,
    }));
    for (const own of ownProps) {
      const index = inheritedProps.findIndex((p) => p.name === own.name);
      if (index < 0) inheritedProps.push(own);
      else inheritedProps[index] = { ...own, inheritedFrom: base.name };
    }
    const inheritedVariants: Component['variants'] = base.variants.map((v) => ({
      ...v,
      inheritedFrom: base.name,
    }));
    for (const own of component.variants) {
      const index = inheritedVariants.findIndex((v) => v.name === own.name);
      if (index < 0) inheritedVariants.push(own);
      else {
        const file =
          files.find((f) => f.path === component.span.file) ?? files[0];
        if (file)
          diagnostics.push(
            diagnostic(
              file,
              own.span,
              'DAC016',
              `${component.name} redeclares inherited variant ${own.name}.`,
              'Choose a different variant name.',
            ),
          );
      }
    }
    if (base.native && component.root) {
      const file =
        files.find((f) => f.path === component.root!.span.file) ?? files[0];
      if (file)
        diagnostics.push(
          diagnostic(
            file,
            component.root.span,
            'DAC019',
            `${component.name} inherits native behavior from ${base.name} and cannot have a root.`,
            'Remove the root element.',
          ),
        );
    }
    component.props = inheritedProps;
    component.variants = inheritedVariants;
    component.slot ??= base.slot;
    component.root = base.native ? null : (component.root ?? base.root);
    component.native = base.native;
    if (base.parts) component.parts = [...base.parts];
  }
}

const maxExpandedElements = 25_000;

export function materialize(
  t: TemplateElement,
  id: string,
  components: Component[],
  roots: Map<string, TemplateElement>,
  projection?: { ownerId: string; elements: TemplateElement[] },
  inheritedValues: Record<string, IRProperty> = {},
  screenBase = '',
  sourceContext = false,
  budget = { count: 0 },
): Element {
  if (++budget.count > maxExpandedElements)
    throw new Error('Element expansion limit exceeded.');
  const component = components.find((c) => c.name === t.type);
  const kind =
    t.kind === 'primitive'
      ? 'primitive'
      : component?.native
        ? 'native'
        : 'composed';
  const properties: Record<string, IRProperty> = {};
  const put = (
    key: string,
    value: IRProperty['value'],
    from: IRProperty['from'],
    span: SourceRange,
  ) => {
    properties[key] = { value, from, span };
  };
  for (const [key, prop] of Object.entries(t.props)) {
    if (prop.value.kind === 'prop') {
      const inherited = inheritedValues[prop.value.name];
      put(
        key,
        inherited?.value ?? { kind: 'none' },
        inherited?.from ?? 'default',
        inherited?.span ?? prop.span,
      );
      continue;
    }
    put(key, prop.value as IRProperty['value'], 'instance', prop.span);
  }
  if (component) {
    const variant = component.variants.find((v) => v.name === t.variant);
    for (const declaration of component.props) {
      const variantValue = variant?.values[declaration.name];
      const instanceValue = t.props[declaration.name];
      const resolvedInstance =
        instanceValue?.value.kind === 'prop'
          ? inheritedValues[instanceValue.value.name]
          : undefined;
      const selected = instanceValue
        ? resolvedInstance
          ? {
              value: resolvedInstance.value,
              span: resolvedInstance.span,
              from: resolvedInstance.from,
            }
          : {
              value: instanceValue.value,
              span: instanceValue.span,
              from: 'instance' as const,
            }
        : variantValue
          ? {
              value: variantValue.value,
              span: variantValue.span,
              from: 'variant' as const,
            }
          : declaration.default !== null
            ? {
                value: declaration.default,
                span: declaration.span,
                from: 'default' as const,
              }
            : {
                value: { kind: 'none' as const },
                span: declaration.span,
                from: 'default' as const,
              };
      put(
        declaration.name,
        selected.value as IRProperty['value'],
        selected.from,
        selected.span,
      );
    }
  }
  const children: Element[] = [];
  const ownTemplates = t.children.filter(
    (c): c is TemplateElement => 'localId' in c,
  );
  const addOwn = (
    child: TemplateElement,
    parentId: string,
    env: Record<string, IRProperty> = {},
  ) => {
    const segment = child.localId.split('/').at(-1) ?? `${child.type}[1]`;
    const childId =
      sourceContext && /^[a-z]/.test(segment)
        ? `${screenBase}:${segment}`
        : `${parentId}/${segment}`;
    children.push(
      materialize(
        child,
        childId,
        components,
        roots,
        undefined,
        env,
        screenBase,
        sourceContext,
        budget,
      ),
    );
  };
  if (kind === 'composed' && component) {
    const root = roots.get(component.name);
    if (root) {
      const projected = ownTemplates.length
        ? { ownerId: id, elements: ownTemplates }
        : projection;
      const rootSegment = root.localId.split('/').at(-1) ?? `${root.type}[1]`;
      children.push(
        materialize(
          root,
          `${id}/${rootSegment}`,
          components,
          roots,
          projected,
          properties,
          screenBase,
          false,
          budget,
        ),
      );
    }
  } else if (kind === 'native') {
    const nativeChildren = ownTemplates.length
      ? ownTemplates
      : (projection?.elements ?? []);
    const siblingCounts = new Map<string, number>();
    nativeChildren.forEach((child) => {
      const owner = ownTemplates.length ? id : projection!.ownerId;
      const siblingCount = (siblingCounts.get(child.type) ?? 0) + 1;
      siblingCounts.set(child.type, siblingCount);
      const segment = child.localId.split('/').at(-1) ?? `${child.type}[1]`;
      const childId =
        sourceContext && /^[a-z]/.test(segment)
          ? `${screenBase}:${segment}`
          : `${owner}/children/${child.type}[${siblingCount}]`;
      children.push(
        materialize(
          child,
          childId,
          components,
          roots,
          undefined,
          ownTemplates.length ? inheritedValues : {},
          screenBase,
          sourceContext,
          budget,
        ),
      );
    });
  } else {
    for (const child of t.children) {
      if ('localId' in child) {
        addOwn(child, id, inheritedValues);
      } else if (projection) {
        const siblingCounts = new Map<string, number>();
        projection.elements.forEach((slotChild) => {
          const siblingCount = (siblingCounts.get(slotChild.type) ?? 0) + 1;
          siblingCounts.set(slotChild.type, siblingCount);
          const segment =
            slotChild.localId.split('/').at(-1) ??
            `${slotChild.type}[${siblingCount}]`;
          const childId = /^[a-z]/.test(segment)
            ? `${screenBase}:${segment}`
            : `${projection.ownerId}/children/${slotChild.type}[${siblingCount}]`;
          children.push(
            materialize(
              slotChild,
              childId,
              components,
              roots,
              undefined,
              {},
              screenBase,
              true,
              budget,
            ),
          );
        });
      }
    }
  }
  return {
    id,
    kind,
    type: t.type,
    variant: t.variant,
    props: properties,
    interactions: t.interactions,
    children,
    span: t.span,
  };
}
