/* eslint-disable @typescript-eslint/no-explicit-any -- loose reaction shapes */
import { vi } from 'vitest';
import type { Bundle } from './index.js';
import type { LibraryApi } from './library.js';
import type { FrameApi } from './frames.js';

const nodesById = new Map<string, FakeNode>();
let nextNodeId = 1;
const triggers = [
  'ON_CLICK',
  'ON_HOVER',
  'ON_PRESS',
  'ON_DRAG',
  'AFTER_TIMEOUT',
  'MOUSE_UP',
  'MOUSE_DOWN',
  'MOUSE_ENTER',
  'MOUSE_LEAVE',
  'ON_KEY_DOWN',
  'ON_MEDIA_HIT',
  'ON_MEDIA_END',
];
const navigations = ['NAVIGATE', 'SWAP', 'OVERLAY', 'SCROLL_TO', 'CHANGE_TO'];
export const nodeWithId = (id: string) => nodesById.get(id);
export const attached = (node: FakeNode | undefined): boolean => {
  for (let n = node; n; n = n.parent) {
    if (n.removed) return false;
    if (n.type === 'PAGE') return true;
  }
  return false;
};

// Models Figma's documented reaction rules and returns what Figma reads back:
// each reaction carries the deprecated singular `action` next to `actions`, with defaults filled.
export class FakeNode {
  id = `1:${nextNodeId++}`;
  constructor() {
    nodesById.set(this.id, this);
  }
  name = '';
  type: 'FRAME' | 'TEXT' | 'INSTANCE' | 'SLOT' | 'PAGE' = 'FRAME';
  reactions: unknown[] = [];
  setReactionsCalls = 0;
  declare x: number;
  declare y: number;
  // Plugins cannot set these; tests configure them the way a designer does in the Prototype panel.
  overlaySettings = { position: 'CENTER', background: 'NONE' };
  get overlayPositionType() {
    return this.overlaySettings.position;
  }
  get overlayBackground() {
    return { type: this.overlaySettings.background };
  }
  async setReactionsAsync(reactions: unknown) {
    this.setReactionsCalls++;
    if (!Array.isArray(reactions))
      throw new Error('reactions must be an array');
    const stored = reactions.map((r: any) => {
      if (!r || !triggers.includes(r.trigger?.type))
        throw new Error('Invalid trigger');
      if (!Array.isArray(r.actions) || !r.actions.length)
        throw new Error('A reaction needs at least one action');
      for (const a of r.actions) {
        if (a.type === 'BACK' || a.type === 'CLOSE') continue;
        if (a.type !== 'NODE') throw new Error(`Unsupported action ${a.type}`);
        if (!navigations.includes(a.navigation))
          throw new Error('Invalid navigation');
        const dest = nodesById.get(a.destinationId);
        if (!attached(dest) || dest!.parent?.type !== 'PAGE')
          throw new Error('Destination must be a top-level frame on a page');
        if (
          a.transition !== null &&
          (typeof a.transition?.type !== 'string' ||
            typeof a.transition.duration !== 'number')
        )
          throw new Error('Invalid transition');
        if (a.overlayRelativePosition && a.navigation !== 'OVERLAY')
          throw new Error('overlayRelativePosition needs an OVERLAY action');
      }
      return {
        action: { ...r.actions[0], preserveScrollPosition: false },
        actions: r.actions.map((a: any) =>
          a.type === 'NODE' ? { ...a, resetScrollPosition: false } : a,
        ),
        trigger: r.trigger,
      };
    });
    this.reactions = stored;
  }
  componentPropertyReferences: Record<string, string> | null = null;
  failAppend = false;
  findAll(predicate: (node: FakeNode) => boolean): FakeNode[] {
    return this.children.flatMap((node) => [
      ...(predicate(node) ? [node] : []),
      ...node.findAll(predicate),
    ]);
  }
  findOne(predicate: (node: FakeNode) => boolean) {
    return this.findAll(predicate)[0] ?? null;
  }
  children: FakeNode[] = [];
  parent?: FakeNode;
  width = 100;
  height = 100;
  data: Record<string, string> = {};
  bindings: Record<string, string> = {};
  layoutMode = 'NONE';
  horizontal = 'FIXED';
  vertical = 'FIXED';
  appendChild(child: FakeNode) {
    if (this.failAppend) throw new Error('Rejected placement');
    const check = (node: FakeNode, editable = false): void => {
      editable ||= node.type === 'SLOT';
      if (node.type === 'INSTANCE' && !editable)
        throw new Error('Cannot append inside instance');
      if (node.parent) check(node.parent, editable);
    };
    check(this);
    if (child.parent)
      child.parent.children = child.parent.children.filter(
        (node) => node !== child,
      );
    child.parent = this;
    this.children.push(child);
  }
  resize(width: number, height: number) {
    if (width <= 0 || height <= 0) throw new Error('Invalid size');
    this.width = width;
    this.height = height;
    if (this.layoutMode !== 'NONE') {
      this.horizontal = 'FIXED';
      this.vertical = 'FIXED';
    }
  }
  get removed() {
    return removedNodes.has(this);
  }
  remove() {
    removedNodes.add(this);
    if (this.parent)
      this.parent.children = this.parent.children.filter(
        (child) => child !== this,
      );
    delete this.parent;
    nodesById.delete(this.id);
  }
  setPluginData(key: string, value: string) {
    this.data[key] = value;
  }
  getPluginData(key: string) {
    return this.data[key] ?? '';
  }
  setBoundVariable(field: string, variable: Variable) {
    const fields = [
      'width',
      'height',
      'itemSpacing',
      'paddingTop',
      'paddingBottom',
      'paddingLeft',
      'paddingRight',
      'cornerRadius',
    ];
    if (!fields.includes(field) || variable.resolvedType !== 'FLOAT')
      throw new Error('Invalid numeric variable binding');
    this.bindings[field] = variable.name;
  }
  set layoutSizingHorizontal(value: string) {
    this.checkSizing(value);
    this.horizontal = value;
  }
  get layoutSizingHorizontal() {
    return this.horizontal;
  }
  set layoutSizingVertical(value: string) {
    this.checkSizing(value);
    this.vertical = value;
  }
  get layoutSizingVertical() {
    return this.vertical;
  }
  checkSizing(value: string) {
    if (value === 'FILL' && (!this.parent || this.parent.layoutMode === 'NONE'))
      throw new Error('FILL before append or without auto layout');
    if (
      value === 'HUG' &&
      this.layoutMode === 'NONE' &&
      this.parent?.layoutMode === 'NONE'
    )
      throw new Error('HUG without auto layout');
  }
}
export const removedNodes = new WeakSet<FakeNode>();
export class FakePage extends FakeNode {
  override type = 'PAGE' as const;
  private starts: { nodeId: string; name: string }[] = [];
  flowWrites = 0;
  get flowStartingPoints() {
    return this.starts;
  }
  set flowStartingPoints(points: { nodeId: string; name: string }[]) {
    for (const p of points)
      if (nodesById.get(p.nodeId)?.parent !== this)
        throw new Error('Flow starting point must be a frame on this page');
    this.flowWrites++;
    this.starts = points;
  }
}
export function fake() {
  const page = new FakePage();
  const api = {
    createFrame: () => new FakeNode(),
    createText: () =>
      new Proxy(Object.assign(new FakeNode(), { type: 'TEXT' }), {
        set(target, key, value) {
          if (key === 'characters' && !('fontName' in target))
            throw new Error('Set fontName before characters');
          return Reflect.set(target, key, value);
        },
      }),
    variables: {
      setBoundVariableForPaint: (
        paint: SolidPaint,
        field: string,
        variable: Variable,
      ) => {
        if (field !== 'color' || variable.resolvedType !== 'COLOR')
          throw new Error('Invalid paint variable binding');
        return { ...paint, boundVariables: { [field]: variable.name } };
      },
    },
  };
  return { page, api: api as unknown as FrameApi };
}
export function flatten(nodes: FakeNode[]): FakeNode[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children)]);
}
export const mixedFont = Symbol('mixed');
export const libraryFont = { family: 'Library Sans', style: 'Medium' };
export class FakeInstance extends FakeNode {
  override type = 'INSTANCE' as const;
  exposedInstances: FakeInstance[] = [];
  componentProperties: Record<
    string,
    { type: string; value: string | boolean }
  >;
  constructor(public main: FakeComponent) {
    super();
    this.layoutMode = main.autoLayout ? 'HORIZONTAL' : 'NONE';
    this.horizontal = main.horizontal;
    this.vertical = main.vertical;
    this.componentProperties = structuredClone(main.properties);
    if (main.slotName) {
      const wrapper = new FakeNode();
      wrapper.name = 'Wrapper';
      wrapper.layoutMode = 'VERTICAL';
      wrapper.parent = this;
      this.children.push(wrapper);
      const slot = new FakeNode();
      slot.name = main.slotName;
      slot.type = main.slotType;
      slot.layoutMode = 'VERTICAL';
      slot.failAppend = main.failPlacement;
      slot.parent = wrapper;
      wrapper.children.push(slot);
    }
    for (const [key, value] of Object.entries(main.variantProperties))
      this.componentProperties[key] = { type: 'VARIANT', value };
  }
  detachInstance() {
    throw new Error('Exporter must never detach library instances');
  }
  setProperties(values: Record<string, string | boolean>) {
    for (const [key, value] of Object.entries(values)) {
      const prop = this.componentProperties[key];
      if (!prop) throw new Error(`Unknown property ${key}`);
      if (
        prop.type === 'TEXT' &&
        this.main.textFonts.some(
          (font) =>
            font !== mixedFont &&
            !this.main.loadedFonts.has(JSON.stringify(font)),
        )
      )
        throw new Error('Unloaded library font');
      if ((prop.type === 'BOOLEAN') !== (typeof value === 'boolean'))
        throw new Error(`Wrong property type ${key}`);
      if (prop.type === 'INSTANCE_SWAP' && !String(value).startsWith('id:'))
        throw new Error('Swap requires a node id');
    }
    const variant = {
      ...this.main.variantProperties,
      ...Object.fromEntries(
        Object.entries(values).filter(
          ([key]) => this.componentProperties[key]?.type === 'VARIANT',
        ),
      ),
    };
    if (this.main.variantSet) {
      const next = this.main.variantSet.children.find((c) =>
        Object.entries(variant).every(([k, v]) => c.variantProperties[k] === v),
      );
      if (!next) throw new Error('Invalid variant combination');
      this.main = next;
    }
    for (const [key, value] of Object.entries(values))
      this.componentProperties[key]!.value = value;
  }
}
export class FakeComponent {
  type = 'COMPONENT' as const;
  id: string;
  parent?: FakeSet;
  variantSet?: FakeSet;
  horizontal = 'FIXED';
  vertical = 'FIXED';
  autoLayout = true;
  slotName: string | undefined;
  slotType: FakeNode['type'] = 'SLOT';
  failPlacement = false;
  textFonts: (FontName | typeof mixedFont)[] = [libraryFont];
  loadedFonts = new Set<string>();
  findAllWithCriteria() {
    return this.textFonts.map((fontName) => ({ fontName }));
  }
  constructor(
    public key: string,
    public variantProperties: Record<string, string>,
    public properties: Record<
      string,
      { type: string; value: string | boolean }
    >,
  ) {
    this.id = `id:${key}:${JSON.stringify(variantProperties)}`;
  }
  createInstance() {
    return new FakeInstance(this);
  }
}
export class FakeSet {
  findAllWithCriteria() {
    return this.children.flatMap((c) => c.findAllWithCriteria());
  }
  type = 'COMPONENT_SET' as const;
  constructor(public children: FakeComponent[]) {
    children.forEach((c) => {
      c.parent = this;
      c.variantSet = this;
    });
  }
  defaultIndex = 0;
  get defaultVariant() {
    return this.children[this.defaultIndex]!;
  }
}
export function library(source: Bundle) {
  const target = fake();
  const entries = new Map<string, FakeComponent | FakeSet>();
  const all = (
    elements: Bundle['ir']['screens'][0]['elements'],
  ): typeof elements =>
    elements.flatMap((el) => [
      el,
      ...all(el.children),
      ...Object.values(el.props).flatMap((p) =>
        p.value.kind === 'component' ? all([p.value.element]) : [],
      ),
    ]);
  const elements = source.ir.screens.flatMap((s) => all(s.elements));
  for (const [name, mapping] of Object.entries(
    source.figmaMapping!.components,
  )) {
    const properties: FakeComponent['properties'] = {};
    const variants: Record<string, Set<string>> = {};
    const add = (key: string, value: string) =>
      (variants[key] ??= new Set()).add(value);
    for (const variant of Object.values(mapping.variants))
      for (const [key, value] of Object.entries(variant.properties))
        add(key, value);
    for (const [prop, m] of Object.entries(mapping.props)) {
      if (m.kind === 'variant') {
        for (const el of elements.filter((e) => e.type === name)) {
          const v = el.props[prop]?.value;
          if (v?.kind === 'enum' || v?.kind === 'string') add(m.name, v.value);
          else if (v?.kind === 'token') add(m.name, v.name);
        }
      } else
        properties[`${m.name.split('#')[0]}#live:123`] = {
          type: {
            text: 'TEXT',
            boolean: 'BOOLEAN',
            'instance swap': 'INSTANCE_SWAP',
          }[m.kind],
          value: m.kind === 'boolean' ? false : '',
        };
    }
    let combinations: Record<string, string>[] = [{}];
    for (const [key, values] of Object.entries(variants))
      combinations = combinations.flatMap((c) =>
        [...values].map((value) => ({ ...c, [key]: value })),
      );
    const components = combinations.map(
      (v) => new FakeComponent(mapping.key, v, properties),
    );
    components.forEach((c) => (c.slotName = mapping.slot));
    entries.set(
      mapping.key,
      Object.keys(variants).length ? new FakeSet(components) : components[0]!,
    );
  }
  const loadedFonts = new Set<string>();
  const loadFontAsync = vi.fn(async (font: FontName) => {
    loadedFonts.add(JSON.stringify(font));
  });
  const importComponentByKeyAsync = vi.fn(async (key: string) => {
    const entry = entries.get(key);
    if (!(entry instanceof FakeComponent))
      throw new Error('Unavailable component');
    entry.loadedFonts = loadedFonts;
    return entry;
  });
  const importComponentSetByKeyAsync = vi.fn(async (key: string) => {
    const entry = entries.get(key);
    if (!(entry instanceof FakeSet))
      throw new Error('Unavailable component set');
    entry.children.forEach((c) => (c.loadedFonts = loadedFonts));
    return entry;
  });
  return {
    ...target,
    entries,
    loadFontAsync,
    importComponentByKeyAsync,
    importComponentSetByKeyAsync,
    api: {
      ...target.api,
      mixed: mixedFont,
      loadFontAsync,
      importComponentByKeyAsync,
      importComponentSetByKeyAsync,
    } as unknown as FrameApi & LibraryApi,
  };
}
