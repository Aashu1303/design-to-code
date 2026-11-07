import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse, type Block, type Node } from './index.js';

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
    expect(card.base?.name.text).toBe('Base');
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
    const start = performance.now();
    const result = parse(source);
    expect(result.diagnostics).toEqual([]);
    expect((result.ast.body[0] as Block).body).toHaveLength(20000);
    expect(performance.now() - start).toBeLessThan(3000);
  });
});
