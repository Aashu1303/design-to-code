import { readFileSync, readdirSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { compile } from '../lower/index.js';

import { describe, expect, test } from 'vitest';

import {
  applyState,
  Project,
  TemplateValue,
  type Element,
  type Property,
} from './index.js';

const fixture = JSON.parse(
  readFileSync(
    new URL(
      '../../../../fixtures/listing/ir/ListingDetail.ir.json',
      import.meta.url,
    ),
    'utf8',
  ),
) as Project;

function mutate(fn: (p: Project) => void, source = fixture): Project {
  const p = structuredClone(source);
  fn(p);
  return p;
}

const composedBodies: Record<string, string> = {
  HostCard: `  Row
    gap: md
    padding: md
    align: center
    Stack
      gap: xs
      Text.title
        text: name
      Text.caption
        text: since
`,
  AttributeRow: `  Row
    justify: between
    padding: xs
    Label
      icon: icon
      text: label
      tone: secondary
    Text.body
      text: value
`,
};
const listingRoot = resolve(
  import.meta.dirname,
  '../../../../fixtures/listing',
);
const composedFiles = (dir: string): { path: string; source: string }[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(dir, entry.name);
    if (entry.isDirectory())
      return entry.name === 'ir' ? [] : composedFiles(path);
    if (
      !/\.(dac|json)$/.test(entry.name) ||
      entry.name === 'figma.json' ||
      entry.name === 'ListingList.dac' ||
      entry.name === 'ListingDetail.empty.dac'
    )
      return [];
    let source = readFileSync(path, 'utf8');
    const body = composedBodies[entry.name.replace('.dac', '')];
    if (body) source = source.replace(' native', '') + body;
    return [{ path: relative(listingRoot, path), source }];
  });
const composedResult = compile(composedFiles(listingRoot));
expect(composedResult.diagnostics).toEqual([]);
const composedFixture = Project.parse(composedResult.project);
const mutateComposed = (fn: (p: Project) => void) =>
  mutate(fn, composedFixture);

const detail = (p: Project) =>
  p.screens.find((screen) => screen.name === 'ListingDetail')!;
const navBar = (p: Project) => detail(p).elements[0]!.children[0]!;
const save = (p: Project) => navBar(p).children[0]!;
const button = (p: Project) => detail(p).elements[0]!.children[5]!;
const component = (p: Project, name: string) =>
  p.components.find((c) => c.name === name)!;

function messages(p: unknown): string[] {
  const r = Project.safeParse(p);
  return r.success ? [] : r.error.issues.map((i) => i.message);
}

function rejects(p: unknown, message?: string) {
  const r = Project.safeParse(p);
  expect(r.success).toBe(false);
  if (message) expect(messages(p).join('\n')).toContain(message);
}

describe('ListingDetail fixture', () => {
  test('validates', () => {
    expect(messages(fixture)).toEqual([]);
  });

  test('has the saved state and the components it uses', () => {
    expect(detail(fixture).states.map((s) => s.name)).toEqual(['saved']);
    const used = new Set<string>();
    const walk = (el: Element) => {
      if (el.kind !== 'primitive') used.add(el.type);
      for (const p of Object.values(el.props))
        if (p.value.kind === 'component') walk(p.value.element);
      el.children.forEach(walk);
    };
    detail(fixture).elements.forEach(walk);
    const declared = new Set(fixture.components.map((c) => c.name));
    expect([...used].filter((u) => !declared.has(u))).toEqual([]);
  });
});

describe('shape', () => {
  test('version is 0.2', () => {
    rejects({ ...fixture, version: '0.1' });
  });

  test('every element needs a source location', () => {
    rejects(
      mutate((p) => {
        delete (navBar(p) as Partial<Element>).span;
      }),
    );
    rejects(
      mutate((p) => {
        navBar(p).span.start.line = 0;
      }),
    );
  });

  test('element ids follow spec section 8', () => {
    for (const id of [
      'NavBar[1]',
      'ListingDetail:NavBar[0]',
      'ListingDetail:Nav Bar[1]',
    ])
      rejects(
        mutate((p) => {
          navBar(p).id = id;
        }),
      );
  });

  test('unknown keys are rejected everywhere', () => {
    rejects(mutate((p) => Object.assign(p, { extra: 1 })));
    rejects(mutate((p) => Object.assign(save(p).props.icon!, { note: 'x' })));
    rejects(mutate((p) => Object.assign(save(p).span, { length: 3 })));
  });
});

describe('no logic (decision 0002)', () => {
  test('no conditions, loops or bindings on elements', () => {
    for (const key of ['if', 'when', 'hidden', 'repeat', 'each', 'bind'])
      rejects(mutate((p) => Object.assign(navBar(p), { [key]: true })));
  });

  test('no expression, variable or binding values', () => {
    const values = [
      { kind: 'expression', op: '+', args: [] },
      { kind: 'binding', path: 'listing.title' },
      { kind: 'variable', name: 'x' },
      { kind: 'prop', name: 'label' },
      { kind: 'string', value: 'a', when: 'saved' },
    ];
    for (const value of values)
      rejects(
        mutate((p) => {
          (navBar(p).props.title as { value: unknown }).value = value;
        }),
      );
  });

  test('actions only navigate', () => {
    for (const action of [
      { kind: 'set', name: 'x' },
      { kind: 'call', fn: 'save' },
      { kind: 'go', screen: 'ContactSheet', presentation: 'popover' },
      { kind: 'state', state: 'saved', if: 'x' },
    ])
      rejects(
        mutate((p) => {
          (button(p).interactions[0] as { action: unknown }).action = action;
        }),
      );
    rejects(
      mutate((p) => {
        (button(p).interactions[0] as { trigger: string }).trigger = 'hover';
      }),
    );
  });
});

describe('fully resolved', () => {
  test('element types resolve to components or primitives', () => {
    rejects(
      mutate((p) => {
        navBar(p).type = 'TopBar';
      }),
      'unknown component "TopBar"',
    );
    rejects(
      mutate((p) => {
        navBar(p).kind = 'composed';
      }),
      'does not match component',
    );
    rejects(
      mutate((p) => {
        button(p).variant = 'huge';
      }),
      'no variant "huge"',
    );
  });

  test('every declared prop is resolved and nothing else is set', () => {
    rejects(
      mutate((p) => {
        delete navBar(p).props.leading;
      }),
      'unresolved prop "leading"',
    );
    rejects(
      mutate((p) => {
        navBar(p).props.colour = navBar(p).props.title!;
      }),
      'has no prop "colour"',
    );
    rejects(
      mutate((p) => {
        const title = detail(p).elements[0]!.children[2]!;
        title.props.gap = title.props.text!;
      }),
      '"Text" has no prop "gap"',
    );
  });

  test('navigation targets exist', () => {
    rejects(
      mutate((p) => {
        p.screens.splice(
          p.screens.findIndex((screen) => screen.name === 'ContactSheet'),
          1,
        );
      }),
      'unknown screen "ContactSheet"',
    );
    rejects(
      mutate((p) => {
        save(p).interactions[0]!.action = { kind: 'state', state: 'liked' };
      }),
      'unknown state "liked"',
    );
  });

  test('state overrides target existing ids', () => {
    rejects(
      mutate((p) => {
        detail(p).states[0]!.overrides[0]!.target = 'ListingDetail:heart';
      }),
      'unknown element "ListingDetail:heart"',
    );
    rejects(
      mutate((p) => {
        detail(p).states[0]!.overrides[0]!.props.id = save(p).props.icon!;
      }),
      'has no prop "id"',
    );
  });

  test('ids are unique per screen and share its prefix', () => {
    rejects(
      mutate((p) => {
        detail(p).elements[0]!.children[1]!.id =
          'ListingDetail:Stack[1]/NavBar[1]';
      }),
      'duplicate element id',
    );
    rejects(
      mutate((p) => {
        detail(p).elements[0]!.children[1]!.id = 'ContactSheet:Space[1]';
      }),
      'must start with "ListingDetail:"',
    );
  });

  test('targets name declared profiles', () => {
    rejects(
      mutate((p) => {
        p.profiles.pop();
      }),
      'unknown profile "web/desktop"',
    );
  });

  test('component declarations are consistent', () => {
    rejects(
      mutateComposed((p) => {
        component(p, 'Button').root = component(p, 'HostCard').root;
      }),
      'native components have no root',
    );
    rejects(
      mutateComposed((p) => {
        component(p, 'HostCard').extends = 'Card';
      }),
      'unknown base component "Card"',
    );
    rejects(
      mutateComposed((p) => {
        component(p, 'Text').variants[1]!.name = 'title';
      }),
      'duplicate variant "title"',
    );
    rejects(
      mutateComposed((p) => {
        const label = component(p, 'AttributeRow').root!.children[0]!;
        if (label.kind !== 'slot')
          label.props.text!.value = { kind: 'prop', name: 'caption' };
      }),
      'unknown prop "caption"',
    );
    rejects(
      mutateComposed((p) => {
        component(p, 'AttributeRow').slot = {
          accepts: null,
          span: navBar(p).span,
        };
      }),
      'slot marker must appear exactly once',
    );
  });
});

describe('screen variants', () => {
  const withVariant = (fn: (p: Project) => void = () => {}) =>
    mutate((p) => {
      const v = structuredClone(detail(p));
      v.name = 'ListingDetail.empty';
      v.variantOf = { base: 'ListingDetail', form: 'replacement' };
      v.states[0]!.inheritedFrom = 'ListingDetail';
      p.screens.push(v);
      fn(p);
    });

  test('a variant is a separate screen pointing at its base', () => {
    expect(messages(withVariant())).toEqual([]);
  });

  test('base must exist and not be a variant', () => {
    rejects(
      withVariant((p) => {
        p.screens[2]!.variantOf!.base = 'Missing';
      }),
      'unknown base screen',
    );
    rejects(
      withVariant((p) => {
        const again = structuredClone(p.screens[2]!);
        again.name = 'ListingDetail.more';
        again.variantOf!.base = 'ListingDetail.empty';
        p.screens.push(again);
      }),
    );
  });

  test('a dotted name needs variantOf', () => {
    rejects(
      withVariant((p) => {
        p.screens[2]!.variantOf = null;
      }),
      'needs variantOf',
    );
  });
});

describe('states (review items 1-3)', () => {
  const hostId = 'ListingDetail:Stack[1]/HostCard[1]';
  const rename = (el: Element): Element => ({
    ...el,
    id: el.id.replace(hostId, 'ListingDetail:host'),
    children: el.children.map(rename),
  });
  const ravi = (span: Property['span']): Property => ({
    value: { kind: 'string', value: 'Ravi Iyer' },
    from: 'override',
    span,
  });

  // Pins the HostCard as `host` and adds a state that renames it.
  const withHostState = (fn: (p: Project) => void = () => {}) =>
    mutateComposed((p) => {
      const stack = detail(p).elements[0]!;
      const host = rename(stack.children[4]!);
      stack.children[4] = host;
      const span = detail(p).states[0]!.span;
      const changed = structuredClone(host);
      changed.props.name = ravi(span);
      const title = changed.children[0]!.children[0]!.children[0]!;
      title.props.text = ravi(span);
      detail(p).states.push({
        name: 'hosted',
        overrides: [
          {
            target: 'ListingDetail:host',
            props: { name: ravi(span) },
            interactions: [],
            span,
          },
        ],
        effects: [{ target: 'ListingDetail:host', element: changed }],
        inheritedFrom: null,
        span,
      });
      fn(p);
    });

  test('a composed-instance state carries resolved descendants', () => {
    const p = withHostState();
    expect(messages(p)).toEqual([]);
    const tree = applyState(detail(p), 'hosted');
    const title = tree[0]!.children[4]!.children[0]!.children[0]!.children[0]!;
    expect(title.id).toBe('ListingDetail:host/Row[1]/Stack[1]/Text[1]');
    expect(title.props.text!.value).toEqual({
      kind: 'string',
      value: 'Ravi Iyer',
    });
    expect(applyState(detail(p), 'default')).toBe(detail(p).elements);
  });

  test('effects must apply the source overrides to the target', () => {
    rejects(
      withHostState((p) => {
        detail(p).states[1]!.effects[0]!.element.props.name =
          detail(p).elements[0]!.children[4]!.props.name!;
      }),
      'effect does not apply override "name"',
    );
    rejects(
      withHostState((p) => {
        detail(p).states[1]!.effects = [
          { target: 'ListingDetail:save', element: save(p) },
        ];
      }),
      'effects must target the override groups',
    );
    rejects(
      mutate((p) => {
        detail(p).states[0]!.effects[0]!.element.interactions = [];
      }),
      'effect does not apply "on tap"',
    );
  });

  test('effect trees keep ids unique and prefixed', () => {
    rejects(
      withHostState((p) => {
        const el = detail(p).states[1]!.effects[0]!.element;
        el.children[0]!.id = 'ListingDetail:Stack[1]/NavBar[1]';
      }),
      'duplicate element id "ListingDetail:Stack[1]/NavBar[1]"',
    );
  });

  test('source targets are screen pins only (spec 3.3, 8)', () => {
    for (const target of [
      'ListingDetail:Stack[1]/NavBar[1]',
      'ListingDetail:attributes/AttributeRow[1]/Row[1]/Label[1]',
    ])
      rejects(
        mutateComposed((p) => {
          detail(p).states[0]!.overrides[0]!.target = target;
        }),
      );
  });

  test('component references inside overrides are validated', () => {
    rejects(
      mutate((p) => {
        const list = detail(p).elements[0]!.children[3]!;
        const empty = structuredClone(list.props.empty!);
        if (empty.value.kind === 'component') {
          empty.value.component = 'Missing';
          empty.value.element.type = 'Missing';
        }
        const changed = structuredClone(list);
        changed.props.empty = empty;
        const st = detail(p).states[0]!;
        st.overrides.push({
          target: 'ListingDetail:attributes',
          props: { empty },
          interactions: [],
          span: st.span,
        });
        st.effects.push({
          target: 'ListingDetail:attributes',
          element: changed,
        });
      }),
      'unknown component "Missing"',
    );
  });
});

describe('review items 5, 6, Q1', () => {
  test('template lists may hold prop references', () => {
    const list = { kind: 'list', items: [{ kind: 'prop', name: 'photo' }] };
    expect(TemplateValue.safeParse(list).success).toBe(true);
    rejects(
      mutateComposed((p) => {
        const label = component(p, 'AttributeRow').root!.children[0]!;
        if (label.kind !== 'slot')
          label.props.text!.value = {
            kind: 'list',
            items: [{ kind: 'prop', name: 'caption' }],
          };
      }),
      'unknown prop "caption"',
    );
  });

  test('span end cannot precede its start', () => {
    rejects(
      mutate((p) => {
        const span = navBar(p).span;
        span.end = { ...span.start, offset: span.start.offset - 1 };
      }),
      'span end must not precede its start',
    );
  });

  test('component reference ids are <owner>#<prop>[<index>]', () => {
    rejects(
      mutate((p) => {
        const empty = detail(p).elements[0]!.children[3]!.props.empty!;
        if (empty.value.kind === 'component')
          empty.value.element.id = 'ListingDetail:attributes#other';
      }),
      'component reference element id must be "ListingDetail:attributes#empty"',
    );
    rejects(
      mutate((p) => {
        const list = detail(p).elements[0]!.children[3]!;
        list.props.empty = {
          ...list.props.empty!,
          value: { kind: 'list', items: [list.props.empty!.value] },
        };
      }),
      'element id must be "ListingDetail:attributes#empty[1]"',
    );
  });
});

describe('resolved token table', () => {
  test('validates every reference against canonical token paths', () => {
    rejects(
      mutate((p) => {
        p.tokens = [];
      }),
      'unknown token',
    );
  });

  test('rejects duplicate paths and values incompatible with their declared type', () => {
    rejects(
      mutate((p) => {
        p.tokens!.push(structuredClone(p.tokens![0]!));
      }),
      'duplicate token',
    );
    rejects(
      mutate((p) => {
        p.tokens![0]!.type = 'dimension';
      }),
      'Invalid dimension value',
    );
  });

  test('accepts legacy 0.2 projects without the additive token table', () => {
    expect(
      Project.safeParse(
        mutate((p) => {
          delete p.tokens;
        }),
      ).success,
    ).toBe(true);
  });
});
