import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compile } from './index.js';

const tokens = {
  path: 'tokens/spacing.json',
  source: JSON.stringify({
    spacing: {
      $type: 'dimension',
      md: { $value: { value: 16, unit: 'px' } },
      sm: { $value: { value: 8, unit: 'px' } },
    },
  }),
};
const run = (declarations: string, body = '  Stack\n') =>
  compile([
    tokens,
    {
      path: 'case.dac',
      source: `use acme-ds@3.2\n${declarations}screen Home\n  targets: [ios/iphone-15, android/compact, web/desktop]\n${body}`,
    },
  ]);

describe('design-system enforcement', () => {
  it('ships all three target profiles without source declarations', () => {
    const result = run('');
    expect(result.diagnostics).toEqual([]);
    expect(result.project?.ds).toEqual({ name: 'acme-ds', version: '3.2' });
    expect(
      result.project?.profiles.map(({ name, viewport, density, safeArea }) => ({
        name,
        viewport,
        density,
        safeArea,
      })),
    ).toEqual([
      {
        name: 'android/compact',
        viewport: { width: 360, height: 800 },
        density: 2.75,
        safeArea: { top: 24, bottom: 0, leading: 0, trailing: 0 },
      },
      {
        name: 'ios/iphone-15',
        viewport: { width: 393, height: 852 },
        density: 3,
        safeArea: { top: 59, bottom: 34, leading: 0, trailing: 0 },
      },
      {
        name: 'web/desktop',
        viewport: { width: 1440, height: 900 },
        density: 1,
        safeArea: { top: 0, bottom: 0, leading: 0, trailing: 0 },
      },
    ]);
  });

  it('lets an explicit profile definition take precedence', () => {
    const result = run(
      'profile ios/iphone-15\n  platform: ios\n  viewport: 100x200\n  density: 1\n',
    );
    expect(result.diagnostics).toEqual([]);
    expect(
      result.project?.profiles.find((p) => p.name === 'ios/iphone-15')?.viewport
        .width,
    ).toBe(100);
  });

  it('applies typed defaults, variant overrides, lists and component references', () => {
    const result = run(
      `component Badge native
  props
    label: Text = "Badge"
component Card native
  props
    title: Text = "Default"
    icon: Icon = heart
    image: Image = photo
    gap: Spacing = md
    enabled: Bool = true
    tone: Tone = quiet
    photos: Image[] = [photo, cover]
    accessory: Badge = Badge
  variant featured
    title: "Featured"
`,
      '  Card.featured\n',
    );
    expect(result.diagnostics).toEqual([]);
    const props = result.project!.screens[0]!.elements[0]!.props;
    expect(props.title?.value).toEqual({ kind: 'string', value: 'Featured' });
    expect(props.icon?.value).toEqual({
      kind: 'asset',
      assetKind: 'icon',
      name: 'heart',
    });
    expect(props.image?.value).toEqual({
      kind: 'asset',
      assetKind: 'image',
      name: 'photo',
    });
    expect(props.enabled?.value).toEqual({ kind: 'bool', value: true });
    expect(props.tone?.value).toEqual({
      kind: 'enum',
      type: 'Tone',
      value: 'quiet',
    });
    expect(props.gap?.value).toEqual({
      kind: 'token',
      category: 'spacing',
      name: 'md',
    });
    expect(props.photos?.value.kind).toBe('list');
    expect(props.accessory?.value.kind).toBe('component');
  });

  it.each([
    ['Text', 'true'],
    ['Icon', '"heart"'],
    ['Image', 'false'],
    ['Bool', 'quiet'],
    ['Tone', '42'],
    ['Image[]', 'photo'],
    ['Text', '["text"]'],
    ['Text[]', '[true]'],
    ['Badge', 'quiet'],
    ['Badge', 'Other'],
  ])('rejects %s value %s with DAC006', (type, value) => {
    const result = run(
      `component Badge native\n  props\n    label: Text = "Badge"\ncomponent Other native\n  props\n    label: Text = "Other"\ncomponent Card native\n  props\n    value: ${type} = ${value}\n`,
      '  Card\n',
    );
    expect(result.project).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toContain('DAC006');
    expect(result.diagnostics.map((d) => d.code)).not.toContain('DAC047');
  });

  it.each(['default', 'variant', 'instance', 'state', 'screen variant'])(
    'checks wrong types in %s values',
    (context) => {
      let declarations = `component Card native\n  props\n    title: Text = ${context === 'default' ? 'true' : '"ok"'}\n`;
      if (context === 'variant')
        declarations += '  variant bad\n    title: true\n';
      let body = `  Card${context === 'variant' ? '.bad' : ''}\n    id: card\n`;
      if (context === 'instance') body += '    title: true\n';
      if (context === 'state')
        body += '  state bad\n    card\n      title: true\n';
      if (context === 'screen variant')
        body += 'screen Home.bad extends Home\n  card\n    title: true\n';
      const result = run(declarations, body);
      expect(result.project).toBeUndefined();
      expect(result.diagnostics.map((d) => d.code)).toContain('DAC006');
    },
  );

  it('inherits variants and lets derived variants override inherited props', () => {
    const result = run(
      `component Base
  props
    gap: Spacing = md
  variant compact
    gap: sm
  Stack
    gap: gap
component Derived extends Base
  props
    gap: Spacing = sm
    label: Text = "new"
  variant spacious
    gap: md
`,
      '  Derived.compact\n  Derived.spacious\n',
    );
    expect(result.diagnostics).toEqual([]);
    const elements = result.project!.screens[0]!.elements;
    expect(elements[0]?.children[0]?.props.gap?.value).toEqual({
      kind: 'token',
      category: 'spacing',
      name: 'sm',
    });
    expect(elements[1]?.children[0]?.props.gap?.value).toEqual({
      kind: 'token',
      category: 'spacing',
      name: 'md',
    });
  });

  it('checks forwarded prop types and resolves inherited props in replacement bodies', () => {
    const invalid = run(
      'component Wrong\n  props\n    gap: Text = "bad"\n  Stack\n    gap: gap\n',
      '  Wrong\n',
    );
    expect(invalid.project).toBeUndefined();
    expect(invalid.diagnostics.map((d) => d.code)).toContain('DAC006');
    const valid = run(
      'component Base\n  props\n    gap: Spacing = sm\n  Stack\n    gap: gap\ncomponent Derived extends Base\n  Row\n    gap: gap\n',
      '  Derived\n',
    );
    expect(valid.diagnostics).toEqual([]);
    expect(
      valid.project!.screens[0]!.elements[0]!.children[0]!.props.gap?.value,
    ).toEqual({ kind: 'token', category: 'spacing', name: 'sm' });
  });

  it('requires the same pinned DS across files, independent of input order', () => {
    const files = [
      {
        path: 'a.dac',
        source:
          'use acme-ds@3.2\ncomponent Card native\n  props\n    label: Text = "Card"\n',
      },
      {
        path: 'b.dac',
        source:
          'use acme-ds@3.3\nscreen Home\n  targets: [ios/iphone-15]\n  Card\n',
      },
    ];
    const result = compile(files);
    expect(result.project).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toEqual(['DAC039']);
    expect(compile([...files].reverse())).toEqual(result);
  });

  it('rejects undeclared properties in state overrides with DAC005', () => {
    const result = run(
      '',
      '  Stack\n    id: root\n  state bad\n    root\n      imaginary: true\n',
    );
    expect(result.project).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toEqual(['DAC005']);
  });

  it.each([
    ['go Missing', 'DAC010'],
    ['state missing', 'DAC041'],
  ])('checks override interaction %s with its catalog code', (action, code) => {
    const result = run(
      '',
      `  Stack\n    id: root\n  state bad\n    root\n      on tap: ${action}\n`,
    );
    expect(result.project).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toEqual([code]);
  });

  it('emits non-blocking DAC100 only when a composed body hides a matching token', () => {
    const result = run(
      'component Spaced\n  props\n    md: Spacing = sm\n  Stack\n    gap: md\n',
      '  Spaced\n',
    );
    expect(result.project).toBeDefined();
    expect(
      result.diagnostics.map(({ code, severity }) => ({ code, severity })),
    ).toEqual([{ code: 'DAC100', severity: 'warning' }]);
    expect(result.diagnostics[0]?.range.start.line).toBe(4);
    expect(
      result.project!.screens[0]!.elements[0]!.children[0]!.props.gap?.value,
    ).toEqual({ kind: 'token', category: 'spacing', name: 'sm' });
    for (const declaration of [
      'component Spaced native\n  props\n    md: Spacing = sm\n',
      'component Spaced\n  props\n    md: Text = "text"\n  Stack\n',
      'component Spaced\n  props\n    md: Align = center\n  Stack\n    align: md\n',
    ]) {
      expect(run(declaration, '  Spaced\n').diagnostics).toEqual([]);
    }
  });

  it.each(['composed', 'native'])(
    'keeps warning fixture %s valid',
    (fixture) => {
      const source = readFileSync(
        new URL(
          `../../../../fixtures/errors/DAC100/${fixture}.dac`,
          import.meta.url,
        ),
        'utf8',
      );
      const result = compile([tokens, { path: 'case.dac', source }]);
      expect(result.project).toBeDefined();
      expect(result.diagnostics.map((d) => d.code)).toEqual(
        fixture.endsWith('composed') ? ['DAC100'] : [],
      );
    },
  );

  it('never emits IR containing random undeclared capitalised names', () => {
    let seed = 0xdecafbad;
    for (let i = 0; i < 250; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const unknown = `Unknown${seed.toString(36)}`;
      for (const body of [`  ${unknown}\n`, `  Stack\n    ${unknown}\n`]) {
        const result = run('', body);
        expect(result.project, unknown).toBeUndefined();
        expect(
          result.diagnostics.map((d) => d.code),
          unknown,
        ).toEqual(['DAC004']);
      }
    }
  });
});
