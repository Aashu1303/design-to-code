import { scalingRatio } from '../test-timing.js';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse, type Block, type Node } from './index.js';
import { lex } from '../lexer/index.js';
import { renderFrame } from '../diagnostics.js';

const root = resolve(import.meta.dirname, '../../../..');
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? files(resolve(dir, e.name))
      : e.name.endsWith('.dac')
        ? [resolve(dir, e.name)]
        : [],
  );
}
const listing = files(resolve(root, 'fixtures/listing'));
const all = (nodes: Node[]): Node[] =>
  nodes.flatMap((n) => ('body' in n ? [n, ...all(n.body)] : [n]));

describe('parse', () => {
  it.each(
    files(resolve(root, 'fixtures/errors')).filter((file) =>
      file.endsWith('-parser.dac'),
    ),
  )('matches failing fixture %s', (file) => {
    const expected = JSON.parse(
      readFileSync(file.replace('.dac', '.expected.json'), 'utf8'),
    ) as unknown;
    expect(
      parse(readFileSync(file, 'utf8'), file).diagnostics.map(
        ({ code, line, column }) => ({ code, line, column }),
      ),
    ).toEqual(expected);
  });
  it.each(listing)('parses %s', (file) => {
    expect(parse(readFileSync(file, 'utf8'), file).diagnostics).toEqual([]);
  });
  it('preserves source names, comments, values, types and actions', () => {
    const source = `# header
use acme-ds@3.2
component Card extends Base
  props
    children: Slot<IconButton>
    images: Image[] = [photo-1, photo-2]
  variant compact
    empty: EmptyState.noItems
  Stack
    id: content # pin
    on tap: go Home.empty as modal
    children
screen Home
  targets: [ios/phone]
  Card.compact
    on longpress: state saved
  state saved
    content
      on tap: back
screen Home.empty extends Home
  content
    text: "😀"
profile ios/phone
  safeArea
    top: 1
`;
    const { ast, diagnostics } = parse(source, 'names.dac');
    expect(diagnostics).toEqual([]);
    expect(
      ast.comments.map((c) =>
        source.slice(c.range.start.offset, c.range.end.offset),
      ),
    ).toEqual(['# header', '# pin']);
    const nodes = all(ast.body);
    for (const node of nodes) {
      expect(node.range.file).toBe('names.dac');
      expect(node.range.end.offset).toBeGreaterThanOrEqual(
        node.range.start.offset,
      );
      if ('name' in node && node.name)
        expect(
          source.slice(
            node.name.range.start.offset,
            node.name.range.end.offset,
          ),
        ).toBe(node.name.text);
    }
    const card = ast.body[1] as Block;
    expect(card.base?.name?.text).toBe('Base');
    expect(nodes.find((n) => n.kind === 'children')).toBeDefined();
    expect(nodes.filter((n) => n.kind === 'interaction')).toMatchObject([
      {
        event: { text: 'tap' },
        action: {
          kind: 'go',
          target: { name: { text: 'Home' }, variant: { text: 'empty' } },
          presentation: { text: 'modal' },
        },
      },
      { action: { kind: 'state', target: { text: 'saved' } } },
      { action: { kind: 'back' } },
    ]);
  });
  it('keeps partial declarations and recovers across independent errors', () => {
    const result = parse(
      'component Broken native extends Base\n  props\n    title: Text =\nscreen Home\n  Stack\n    Text\n    gap: md\nprofile web/desktop\n  density: 1\n',
    );
    expect(result.diagnostics.map((d) => d.code)).toEqual(
      expect.arrayContaining(['DAC020', 'DAC036', 'DAC003']),
    );
    expect(result.ast.body).toHaveLength(3);
    expect((result.ast.body[0] as Block).body).toHaveLength(1);
  });
  it.each(['Photo-1', 'Card.extra.more'])(
    'rejects malformed upper name %s',
    (n) => {
      expect(
        parse(`component ${n}\n  Stack\n`).diagnostics.length,
      ).toBeGreaterThan(0);
    },
  );
  it('rejects reserved profile segments in declarations and values', () => {
    expect(
      parse(
        'profile state/phone\n  density: 1\nscreen Home\n  targets: [ios/true]\n',
      ).diagnostics.map((d) => d.code),
    ).toEqual(['DAC036', 'DAC036']);
  });
  it('rejects multiline and trailing-comma lists', () => {
    for (const text of ['[a,]', '[a,\n      b]'])
      expect(
        parse(`screen Home\n  targets: ${text}\n`).diagnostics.length,
      ).toBeGreaterThan(0);
  });
  it('enforces component and screen order', () => {
    for (const source of [
      'component Card\n  Stack\n  props\n    title: Text\n',
      'component Card\n  Stack\n  Row\n',
      'screen Home\n  state saved\n    pin\n      text: "x"\n  Stack\n',
      'screen Home\n  Stack\nuse ds@1.0\n',
    ])
      expect(parse(source).diagnostics.length).toBeGreaterThan(0);
  });
  it.each([
    'on tap: go home',
    'gap: state',
    'on tap: state Saved',
    'gap md',
    'gap: ,',
    'gap: md, padding: sm',
    'on tapp: back',
  ])('reports only the first error on a broken line: %s', (text) => {
    const source = `screen Home\n  Stack\n    ${text}\n    Text\n`;
    const result = parse(source);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]!.line).toBe(3);
    expect((result.ast.body[0] as Block).body[0]).toMatchObject({
      body: expect.arrayContaining([
        {
          kind: 'element',
          name: { text: 'Text', range: expect.anything() },
          body: [],
          range: expect.anything(),
        },
      ]),
    });
    const lexical = lex(source, '<input>').diagnostics;
    if (lexical.length) expect(result.diagnostics).toEqual(lexical);
  });
  it.each([
    'screen Home\n\tStack\n',
    'screen Home\n    Stack\n',
    'screen Home\n  Stack\n    Text\n   Row\n',
  ])('does not add parser errors to lexer failures: %s', (source) => {
    expect(parse(source).diagnostics).toEqual(
      lex(source, '<input>').diagnostics,
    );
  });
  it('skips rejected statement bodies and preserves following siblings', () => {
    const result = parse(
      'screen Home.empty extends Home\n  state saved\n    pin\n      text: "bad"\n  Stack\n',
    );
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]).toMatchObject({ line: 2, column: 3 });
    expect((result.ast.body[0] as Block).body).toMatchObject([
      { kind: 'element', name: { text: 'Stack' } },
    ]);
    const indent = parse('use acme-ds@3.2\n  Stack\n');
    expect(indent.diagnostics).toHaveLength(1);
    expect(indent.diagnostics[0]).toMatchObject({ line: 2, column: 3 });
  });
  it('renders spans with tildes and visible tabs, without carriage returns', () => {
    expect(renderFrame('a→b😀c', 2, 3, 2)).toBe('  2 | a→b😀c\n    |   ^~');
    const d = parse('screen Home\r\n  Stack\r\n    on tapp: back\r\n')
      .diagnostics[0]!;
    expect(d).toMatchObject({ line: 3, column: 8 });
    expect(d.frame).toContain('^~~~');
    expect(d.frame).not.toContain('\r');
    expect(parse('screen Home\n\tStack\n').diagnostics[0]!.frame).toContain(
      '→Stack',
    );
  });
  it('names misplaced properties and gives a concrete edit', () => {
    const d = parse('screen Home\n  Stack\n    Text\n    gap: md\n')
      .diagnostics[0]!;
    expect(d.message).toContain('The gap property');
    expect(d.hint).toBe('Move this property above the first child.');
    const missing = parse('screen Home\n  Stack\n    on tap: go home\n')
      .diagnostics[0]!;
    expect(missing.message).toContain('a name starting with a capital letter');
    expect(missing.message).not.toMatch(/UPPER|LOWER|NEWLINE/);
  });
  it.each(['native extends Base', 'extends Base native'])(
    'keeps native and points at it in %s',
    (header) => {
      const source = `component Card ${header}\n  Stack\n`;
      const result = parse(source);
      expect(result.diagnostics).toHaveLength(1);
      expect(result.diagnostics[0]!.range.start.offset).toBe(
        source.indexOf('native'),
      );
      const block = result.ast.body[0] as Block;
      expect(block.native?.text).toBe('native');
      expect(block.base?.name?.text).toBe('Base');
    },
  );
  it.each(['go', 'go home', 'state', 'state Saved'])(
    'omits missing action names in %s',
    (action) => {
      const result = parse(`screen Home\n  Stack\n    on tap: ${action}\n`);
      const nodes = all(result.ast.body);
      const interaction = nodes.find((n) => n.kind === 'interaction');
      expect(interaction).toBeDefined();
      if (interaction?.kind === 'interaction') {
        const target = interaction.action?.target;
        if (target && 'kind' in target)
          expect(target).not.toHaveProperty('name');
        else expect(target).toBeUndefined();
      }
      expect(result.diagnostics).toHaveLength(1);
      const partial = parse('component\n  Stack\n').ast.body[0];
      expect(partial).not.toHaveProperty('name');
    },
  );
  it('ends statement ranges before comments, newlines and dedents', () => {
    const source =
      'use acme-ds@3.2 # use\r\ncomponent Card\r\n  props\r\n    title: Text = "ok" # prop\r\n  Stack # element\r\n    text: title # property\r\n    on tap: back # action\r\n    children # marker\r\n';
    const result = parse(source);
    expect(result.diagnostics).toEqual([]);
    expect(
      all(result.ast.body).map((n) =>
        source
          .slice(n.range.start.offset, n.range.end.offset)
          .split('\n')
          .at(-1),
      ),
    ).toEqual([
      'use acme-ds@3.2',
      '    children',
      '    title: Text = "ok"',
      'title: Text = "ok"',
      '    children',
      'text: title',
      'on tap: back',
      'children',
    ]);
  });
  it('skips the rejected screen children body without a cascade', () => {
    const result = parse(
      'screen Home\n  children\n    Stack\n      Text\n  Row\n',
    );
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]).toMatchObject({
      code: 'DAC027',
      line: 2,
      column: 3,
    });
    expect((result.ast.body[0] as Block).body).toMatchObject([
      { kind: 'children' },
      { kind: 'element', name: { text: 'Row' } },
    ]);
  });
  it.each(['component', 'screen'])(
    'points empty %s errors at the header',
    (kind) => {
      for (const header of [kind, `${kind} Empty`]) {
        const result = parse(`${header}\n\n\n`);
        expect(result.diagnostics).toHaveLength(1);
        expect(result.diagnostics[0]).toMatchObject({ line: 1, column: 1 });
        if (header !== kind) {
          expect(result.diagnostics[0]!.code).toBe('DAC001');
          expect(result.diagnostics[0]!.hint).toBe(
            'Indent at least one child by 2 spaces under this line.',
          );
        } else expect(result.diagnostics[0]!.hint).toContain('Add a name');
      }
    },
  );
  it('stays fast on a long error-dense line and emits one diagnostic', () => {
    const source = `screen Home\n  targets: [${','.repeat(80000)}]\n  Stack\n`;
    const result = parse(source);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]!.line).toBe(2);
    expect((result.ast.body[0] as Block).body.at(-1)).toMatchObject({
      kind: 'element',
      name: { text: 'Stack' },
    });
    expect(
      scalingRatio((scale) =>
        parse(
          `screen Home\n  targets: [${','.repeat(10000 * scale)}]\n  Stack\n`,
        ),
      ),
    ).toBeLessThan(24);
  }, 30_000);
  it('handles fixture truncations without throwing', () => {
    for (const file of listing) {
      const source = readFileSync(file, 'utf8');
      for (let end = 0; end <= source.length; end += 7)
        expect(() => parse(source.slice(0, end), file)).not.toThrow();
    }
  });
  it('handles deterministic random token soup and excessive nesting', () => {
    let seed = 13;
    const words = [
      'screen',
      'component',
      'profile',
      'Home',
      'Photo-1',
      'props',
      'children',
      ':',
      '.',
      '[',
      ']',
      ',',
      'go',
      'state',
      'as',
      '"hi"',
      '@',
      '1',
      'ios/true',
      '#comment',
      '\n',
      '  ',
      '?',
      '\ud800',
    ];
    for (let run = 0; run < 500; run++) {
      let source = '';
      for (let n = 0; n < 80; n++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        source += words[seed % words.length] + ' ';
      }
      expect(() => parse(source)).not.toThrow();
    }
    expect(() =>
      parse(
        `screen Home\n  targets: ${'['.repeat(10000)}a${']'.repeat(10000)}\n`,
      ),
    ).not.toThrow();
    expect(() =>
      parse(
        'screen Home\n' +
          Array.from(
            { length: 1000 },
            (_, n) => '  '.repeat(n + 1) + 'Stack\n',
          ).join(''),
      ),
    ).not.toThrow();
  });
  it('parses a large generated file in linear work', () => {
    const source =
      'screen Home\n' + '  Text\n    text: "hello"\n'.repeat(20000);
    const result = parse(source);
    expect(result.diagnostics).toEqual([]);
    expect((result.ast.body[0] as Block).body).toHaveLength(20000);
    expect(
      scalingRatio((scale) =>
        parse(
          'screen Home\n' + '  Text\n    text: "hello"\n'.repeat(2500 * scale),
        ),
      ),
    ).toBeLessThan(24);
  }, 30_000);
});
