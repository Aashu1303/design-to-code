import type { ir } from '@dac/compiler';
import type { Bundle } from './index.js';

export type LibraryApi = Pick<
  PluginAPI,
  | 'importComponentByKeyAsync'
  | 'importComponentSetByKeyAsync'
  | 'loadFontAsync'
  | 'mixed'
>;
export type InstanceFactory = (element: ir.Element) => InstanceNode;
type Imported = ComponentNode | ComponentSetNode;
const failure = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

// Cache successful and failed imports, including component-set probes, for this run only.
export async function prepareLibrary(
  api: LibraryApi,
  bundle: Bundle,
  elements: ir.Element[],
): Promise<InstanceFactory> {
  const imports = new Map<string, Promise<Imported>>();
  const load = (key: string) => {
    let pending = imports.get(key);
    if (!pending) {
      pending = api
        .importComponentByKeyAsync(key)
        .catch(async (componentError: unknown) => {
          try {
            return await api.importComponentSetByKeyAsync(key);
          } catch (setError) {
            throw new Error(
              `Cannot import key ${key}: ${failure(componentError)}; ${failure(setError)}`,
            );
          }
        });
      imports.set(key, pending);
    }
    return pending;
  };
  const loaded = new Map<string, Imported | Error>();
  const fonts = new Map<string, Promise<void>>();
  const loadFonts = async (node: Imported) => {
    const texts = node.findAllWithCriteria({ types: ['TEXT'] });
    await Promise.all(
      texts.map((text) => {
        const font = text.fontName;
        if (font === api.mixed) return;
        const key = JSON.stringify(font);
        let pending = fonts.get(key);
        if (!pending) {
          pending = api.loadFontAsync(font);
          fonts.set(key, pending);
        }
        return pending;
      }),
    );
  };
  const visit = (el: ir.Element) => {
    const mapping = bundle.figmaMapping?.components[el.type];
    if (
      el.kind === 'native' &&
      mapping &&
      (!el.children.length || mapping.slot)
    ) {
      void load(mapping.key);
      for (const [name, prop] of Object.entries(mapping.props)) {
        const v = el.props[name]?.value;
        if (prop.kind === 'instance swap' && v?.kind === 'string')
          void load(v.value);
      }
    }
    el.children.forEach(visit);
    for (const prop of Object.values(el.props))
      if (prop.value.kind === 'component') visit(prop.value.element);
  };
  elements.forEach(visit);
  await Promise.all(
    [...imports].map(async ([key, pending]) => {
      try {
        const node = await pending;
        await loadFonts(node);
        loaded.set(key, node);
      } catch (error) {
        loaded.set(key, new Error(failure(error)));
      }
    }),
  );
  const imported = (key: string) => {
    const value = loaded.get(key);
    if (!value) throw new Error(`Missing imported key ${key}`);
    if (value instanceof Error) throw value;
    return value;
  };
  const component = (key: string, values: Record<string, string>) => {
    const node = imported(key);
    // Remote component nodes need not expose their set parent. Let Figma
    // switch those instances through setProperties instead of finding siblings.
    if (node.type !== 'COMPONENT_SET') return node;
    const candidates = node.children.filter(
      (child): child is ComponentNode => child.type === 'COMPONENT',
    );
    const matches = (
      candidate: ComponentNode,
      wanted: Record<string, string>,
    ) =>
      Object.entries(wanted).every(
        ([name, value]) => candidate.variantProperties?.[name] === value,
      );
    const defaults = { ...node.defaultVariant.variantProperties, ...values };
    const found = matches(node.defaultVariant, values)
      ? node.defaultVariant
      : (candidates.find((candidate) => matches(candidate, defaults)) ??
        candidates.find((candidate) => matches(candidate, values)));
    if (!found)
      throw new Error(`No variant for ${key}: ${JSON.stringify(values)}`);
    return found;
  };
  const variantValues = (el: ir.Element) => {
    const mapping = bundle.figmaMapping?.components[el.type];
    if (!mapping) throw new Error(`No mapping for ${el.type}`);
    const variant = el.variant ? mapping.variants[el.variant] : undefined;
    if (el.variant && !variant)
      throw new Error(`No mapping for variant ${el.type}.${el.variant}`);
    const values = { ...variant?.properties };
    for (const [name, prop] of Object.entries(mapping.props)) {
      const v = el.props[name]?.value;
      if (prop.kind === 'variant' && v && v.kind !== 'none') {
        if (v.kind !== 'enum' && v.kind !== 'string' && v.kind !== 'token')
          throw new Error(`Invalid variant prop ${name}`);
        values[prop.name] = v.kind === 'token' ? v.name : v.value;
      }
    }
    return { mapping, values };
  };
  return (el) => {
    if (el.children.length && !bundle.figmaMapping?.components[el.type]?.slot)
      throw new Error('Native slot children have no placement in the mapping');
    const { mapping, values } = variantValues(el);
    const main = component(mapping.key, values);
    const instance = main.createInstance();
    try {
      const properties: Record<string, string | boolean> = {};
      for (const [name, value] of Object.entries(values))
        properties[name] = value;
      for (const [name, prop] of Object.entries(mapping.props)) {
        const v = el.props[name]?.value;
        if (!v || v.kind === 'none' || prop.kind === 'variant') continue;
        const expected = {
          text: 'TEXT',
          boolean: 'BOOLEAN',
          'instance swap': 'INSTANCE_SWAP',
        }[prop.kind];
        const matches = Object.entries(instance.componentProperties).filter(
          ([key, value]) =>
            value.type === expected &&
            (key === prop.name ||
              key.split('#')[0] === prop.name.split('#')[0]),
        );
        const exact = matches.find(([key]) => key === prop.name);
        const key =
          exact?.[0] ?? (matches.length === 1 ? matches[0]![0] : undefined);
        if (!key)
          throw new Error(
            `Cannot resolve ${prop.kind} property ${name} → ${prop.name}`,
          );
        if (prop.kind === 'text' && v.kind === 'string')
          properties[key] = v.value;
        else if (prop.kind === 'boolean' && v.kind === 'bool')
          properties[key] = v.value;
        else if (prop.kind === 'instance swap') {
          let target: ComponentNode;
          if (v.kind === 'string') target = component(v.value, {});
          else if (v.kind === 'component') {
            const nested = variantValues(v.element);
            target = component(nested.mapping.key, nested.values);
            if (
              Object.entries(nested.values).some(
                ([name, value]) => target.variantProperties?.[name] !== value,
              )
            )
              throw new Error(
                `Instance swap ${name} needs a component-set key to resolve its variant`,
              );
            if (
              v.element.children.length ||
              Object.entries(nested.mapping.props).some(
                ([p, m]) =>
                  m.kind !== 'variant' &&
                  v.element.props[p]?.value.kind !== 'none' &&
                  v.element.props[p],
              )
            )
              throw new Error(
                `Instance swap ${name} cannot apply nested overrides or slots`,
              );
          } else throw new Error(`Invalid instance swap prop ${name}`);
          properties[key] = target.id;
        } else throw new Error(`Invalid ${prop.kind} prop ${name}`);
      }
      instance.setProperties(properties);
      return instance;
    } catch (error) {
      instance.remove();
      throw error;
    }
  };
}
