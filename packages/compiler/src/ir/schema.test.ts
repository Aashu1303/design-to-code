import { readFileSync } from 'node:fs';

import { describe, expect, test } from 'vitest';

import { Project, type Element } from './index.js';

const fixture = JSON.parse(
  readFileSync(
    new URL(
      '../../../../fixtures/listing/ir/ListingDetail.ir.json',
      import.meta.url,
    ),
    'utf8',
  ),
) as Project;

function mutate(fn: (p: Project) => void): Project {
  const p = structuredClone(fixture);
  fn(p);
  return p;
}

const detail = (p: Project) => p.screens[0]!;
const navBar = (p: Project) => detail(p).elements[0]!;
const save = (p: Project) => navBar(p).children[0]!;
const button = (p: Project) => detail(p).elements[3]!.children[3]!;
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
        const space = detail(p).elements[1]!;
        space.props.gap = space.props.size!;
      }),
      '"Space" has no prop "gap"',
    );
  });

  test('navigation targets exist', () => {
    rejects(
      mutate((p) => {
        p.screens.pop();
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
        detail(p).elements[1]!.id = 'ListingDetail:NavBar[1]';
      }),
      'duplicate element id',
    );
    rejects(
      mutate((p) => {
        detail(p).elements[1]!.id = 'ContactSheet:Space[1]';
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
      mutate((p) => {
        component(p, 'Button').root = component(p, 'HostCard').root;
      }),
      'native components have no root',
    );
    rejects(
      mutate((p) => {
        component(p, 'HostCard').extends = 'Card';
      }),
      'unknown base component "Card"',
    );
    rejects(
      mutate((p) => {
        component(p, 'Text').variants[1]!.name = 'title';
      }),
      'duplicate variant "title"',
    );
    rejects(
      mutate((p) => {
        const label = component(p, 'AttributeRow').root!.children[0]!;
        if (label.kind !== 'slot')
          label.props.text!.value = { kind: 'prop', name: 'caption' };
      }),
      'unknown prop "caption"',
    );
    rejects(
      mutate((p) => {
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
