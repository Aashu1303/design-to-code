import { z } from 'zod';
import { ResolvedToken } from '../tokens/values.js';

export const IR_VERSION = '0.3';

const UPPER = /^[A-Z][A-Za-z0-9]*$/;
const LOWER_SRC = '[a-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*';
const LOWER = new RegExp(`^${LOWER_SRC}$`);
const SEGMENT = `(?:[A-Z][A-Za-z0-9]*\\[[1-9][0-9]*\\]|${LOWER_SRC})`;
const PATH = `${SEGMENT}(?:/${SEGMENT}|#${LOWER_SRC}(?:\\[[1-9][0-9]*\\])*)*`;

const upper = z.string().regex(UPPER);
const lower = z.string().regex(LOWER);
const screenName = z
  .string()
  .regex(new RegExp(`^[A-Z][A-Za-z0-9]*(?:\\.${LOWER_SRC})?$`));
const profileName = z.string().regex(new RegExp(`^${LOWER_SRC}/${LOWER_SRC}$`));
const elementId = z.string().regex(new RegExp(`^[A-Z][A-Za-z0-9]*:${PATH}$`));
const pinId = z.string().regex(new RegExp(`^[A-Z][A-Za-z0-9]*:${LOWER_SRC}$`));
const localId = z.string().regex(new RegExp(`^${PATH}$`));
const count = z.number().int().nonnegative();

export const Position = z.strictObject({
  line: z.number().int().positive(),
  column: z.number().int().positive(),
  offset: count,
});

export const Span = z
  .strictObject({ file: z.string().min(1), start: Position, end: Position })
  .refine(
    ({ start, end }) =>
      end.offset >= start.offset &&
      (end.line > start.line ||
        (end.line === start.line && end.column >= start.column)),
    'span end must not precede its start',
  )
  .meta({ id: 'Span' });

const StringValue = z.strictObject({
  kind: z.literal('string'),
  value: z.string(),
});
const NumberValue = z.strictObject({
  kind: z.literal('number'),
  value: z.number(),
});
const RatioValue = z.strictObject({
  kind: z.literal('ratio'),
  width: count,
  height: count,
});
const SizeValue = z.strictObject({
  kind: z.literal('size'),
  width: count,
  height: count,
});
const BoolValue = z.strictObject({
  kind: z.literal('bool'),
  value: z.boolean(),
});
const NoneValue = z.strictObject({ kind: z.literal('none') });
const TokenValue = z.strictObject({
  kind: z.literal('token'),
  category: lower,
  name: z.string().min(1),
});
const EnumValue = z.strictObject({
  kind: z.literal('enum'),
  type: upper,
  value: lower,
});
const AssetValue = z.strictObject({
  kind: z.literal('asset'),
  assetKind: z.enum(['icon', 'image']),
  name: lower,
});

export const ScalarValue = z
  .discriminatedUnion('kind', [
    StringValue,
    NumberValue,
    RatioValue,
    SizeValue,
    BoolValue,
    NoneValue,
    TokenValue,
    EnumValue,
    AssetValue,
  ])
  .meta({ id: 'ScalarValue' });
export type ScalarValue = z.infer<typeof ScalarValue>;

export const ComponentRef = z
  .strictObject({
    kind: z.literal('component'),
    component: upper,
    variant: lower.nullable(),
  })
  .meta({ id: 'ComponentRef' });
export type ComponentRef = z.infer<typeof ComponentRef>;

export type LiteralValue =
  ScalarValue | ComponentRef | { kind: 'list'; items: LiteralValue[] };
export const LiteralValue: z.ZodType<LiteralValue> = z
  .union([
    ScalarValue,
    ComponentRef,
    z.strictObject({
      kind: z.literal('list'),
      items: z.array(z.lazy(() => LiteralValue)),
    }),
  ])
  .meta({ id: 'LiteralValue' });

export const PropRef = z
  .strictObject({ kind: z.literal('prop'), name: lower })
  .meta({ id: 'PropRef' });
export type PropRef = z.infer<typeof PropRef>;

export type TemplateValue =
  | ScalarValue
  | ComponentRef
  | PropRef
  | { kind: 'list'; items: TemplateValue[] };
export const TemplateValue: z.ZodType<TemplateValue> = z
  .union([
    ScalarValue,
    ComponentRef,
    PropRef,
    z.strictObject({
      kind: z.literal('list'),
      items: z.array(z.lazy(() => TemplateValue)),
    }),
  ])
  .meta({ id: 'TemplateValue' });

export const Action = z
  .discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('go'),
      screen: screenName,
      presentation: z.enum(['push', 'sheet', 'modal']),
    }),
    z.strictObject({ kind: z.literal('back') }),
    z.strictObject({ kind: z.literal('state'), state: lower }),
  ])
  .meta({ id: 'Action' });
export type Action = z.infer<typeof Action>;

export const Interaction = z
  .strictObject({
    trigger: z.enum(['tap', 'longpress']),
    part: lower.optional(),
    action: Action,
    span: Span,
  })
  .meta({ id: 'Interaction' });
export type Interaction = z.infer<typeof Interaction>;

export const ElementKind = z.enum(['primitive', 'native', 'composed']);
export const PRIMITIVES = ['Stack', 'Row', 'List', 'Space'] as const;
export const UNIVERSAL_PROPS = ['width', 'height'] as const;

const propName = lower;
const From = z.enum(['default', 'variant', 'instance', 'override']);

export interface Element {
  id: string;
  kind: z.infer<typeof ElementKind>;
  type: string;
  variant: string | null;
  props: Record<string, Property>;
  interactions: Interaction[];
  children: Element[];
  span: z.infer<typeof Span>;
}
export interface Property {
  value: Value;
  from: z.infer<typeof From>;
  span: z.infer<typeof Span>;
}
export type ExpandedComponentRef = ComponentRef & { element: Element };
export type Value =
  ScalarValue | ExpandedComponentRef | { kind: 'list'; items: Value[] };

export const ExpandedComponentRef: z.ZodType<ExpandedComponentRef> = z
  .strictObject({
    kind: z.literal('component'),
    component: upper,
    variant: lower.nullable(),
    element: z.lazy(() => Element),
  })
  .meta({ id: 'ExpandedComponentRef' });

export const Value: z.ZodType<Value> = z
  .union([
    ScalarValue,
    ExpandedComponentRef,
    z.strictObject({
      kind: z.literal('list'),
      items: z.array(z.lazy(() => Value)),
    }),
  ])
  .meta({ id: 'Value' });

export const Property: z.ZodType<Property> = z
  .strictObject({ value: Value, from: From, span: Span })
  .meta({ id: 'Property' });

export const Element: z.ZodType<Element> = z
  .strictObject({
    id: elementId,
    kind: ElementKind,
    type: upper,
    variant: lower.nullable(),
    props: z.record(propName, Property),
    interactions: z.array(Interaction),
    children: z.array(z.lazy(() => Element)),
    span: Span,
  })
  .meta({ id: 'Element' });

export const TemplateProperty = z
  .strictObject({ value: TemplateValue, span: Span })
  .meta({ id: 'TemplateProperty' });
export type TemplateProperty = z.infer<typeof TemplateProperty>;

export const SlotMarker = z
  .strictObject({ kind: z.literal('slot'), span: Span })
  .meta({ id: 'SlotMarker' });
export type SlotMarker = z.infer<typeof SlotMarker>;

export interface TemplateElement {
  localId: string;
  kind: z.infer<typeof ElementKind>;
  type: string;
  variant: string | null;
  props: Record<string, TemplateProperty>;
  interactions: Interaction[];
  children: (TemplateElement | SlotMarker)[];
  span: z.infer<typeof Span>;
}
export const TemplateElement: z.ZodType<TemplateElement> = z
  .strictObject({
    localId,
    kind: ElementKind,
    type: upper,
    variant: lower.nullable(),
    props: z.record(propName, TemplateProperty),
    interactions: z.array(Interaction),
    children: z.array(z.union([z.lazy(() => TemplateElement), SlotMarker])),
    span: Span,
  })
  .meta({ id: 'TemplateElement' });

export type PropType =
  | { kind: 'text' | 'number' | 'bool' | 'ratio' | 'icon' | 'image' }
  | { kind: 'ds'; name: string }
  | { kind: 'component'; component: string }
  | { kind: 'list'; of: PropType };
export const PropType: z.ZodType<PropType> = z
  .union([
    z.strictObject({
      kind: z.enum(['text', 'number', 'bool', 'ratio', 'icon', 'image']),
    }),
    z.strictObject({ kind: z.literal('ds'), name: upper }),
    z.strictObject({ kind: z.literal('component'), component: upper }),
    z.strictObject({ kind: z.literal('list'), of: z.lazy(() => PropType) }),
  ])
  .meta({ id: 'PropType' });

export const PropDecl = z
  .strictObject({
    name: propName,
    type: PropType,
    default: LiteralValue.nullable(),
    inheritedFrom: upper.nullable(),
    span: Span,
  })
  .meta({ id: 'PropDecl' });
export type PropDecl = z.infer<typeof PropDecl>;

export const VariantDecl = z
  .strictObject({
    name: lower,
    values: z.record(
      propName,
      z.strictObject({ value: LiteralValue, span: Span }),
    ),
    inheritedFrom: upper.nullable(),
    span: Span,
  })
  .meta({ id: 'VariantDecl' });
export type VariantDecl = z.infer<typeof VariantDecl>;

export const Component = z
  .strictObject({
    name: upper,
    native: z.boolean(),
    parts: z.array(lower).optional(),
    extends: upper.nullable(),
    props: z.array(PropDecl),
    variants: z.array(VariantDecl),
    slot: z.strictObject({ accepts: upper.nullable(), span: Span }).nullable(),
    root: TemplateElement.nullable(),
    span: Span,
  })
  .meta({ id: 'Component' });
export type Component = z.infer<typeof Component>;

export const Override = z
  .strictObject({
    target: pinId,
    props: z.record(propName, Property),
    interactions: z.array(Interaction),
    span: Span,
  })
  .meta({ id: 'Override' });
export type Override = z.infer<typeof Override>;

export const Effect = z
  .strictObject({ target: pinId, element: Element })
  .meta({ id: 'Effect' });
export type Effect = z.infer<typeof Effect>;

export const State = z
  .strictObject({
    name: lower,
    overrides: z.array(Override).min(1),
    effects: z.array(Effect).min(1),
    inheritedFrom: screenName.nullable(),
    span: Span,
  })
  .meta({ id: 'State' });
export type State = z.infer<typeof State>;

export const Screen = z
  .strictObject({
    name: screenName,
    variantOf: z
      .strictObject({ base: upper, form: z.enum(['overrides', 'replacement']) })
      .nullable(),
    targets: z.array(profileName).min(1),
    elements: z.array(Element),
    states: z.array(State),
    span: Span,
  })
  .meta({ id: 'Screen' });
export type Screen = z.infer<typeof Screen>;

const inset = z.number().nonnegative();
export const Profile = z
  .strictObject({
    name: profileName,
    platform: z.enum(['ios', 'android', 'web']),
    viewport: z.strictObject({ width: count, height: count }),
    density: z.number().positive(),
    safeArea: z.strictObject({
      top: inset,
      bottom: inset,
      leading: inset,
      trailing: inset,
    }),
    span: Span,
  })
  .meta({ id: 'Profile' });
export type Profile = z.infer<typeof Profile>;

export const ProjectShape = z
  .strictObject({
    version: z.literal(IR_VERSION),
    ds: z.strictObject({
      name: lower,
      version: z.string().regex(/^[0-9]+\.[0-9]+(?:\.[0-9]+)?$/),
    }),
    tokens: z.array(ResolvedToken).optional(),
    profiles: z.array(Profile),
    components: z.array(Component),
    screens: z.array(Screen),
  })
  .meta({
    id: 'Project',
    title: 'Design-as-Code IR',
    description:
      'Fully resolved output of the dac compiler. See packages/compiler/src/ir/README.md.',
  });
export type Project = z.infer<typeof ProjectShape>;
