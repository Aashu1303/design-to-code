import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { beforeAll, expect, test } from 'vitest';
import { Registry, type IGrammar } from 'vscode-textmate';
import { loadWASM, OnigScanner, OnigString } from 'vscode-oniguruma';
import { keywords } from '@dac/compiler';

const root = resolve(process.cwd());
const require = createRequire(import.meta.url);
let grammar: IGrammar;

beforeAll(async () => {
  await loadWASM(
    await readFile(require.resolve('vscode-oniguruma/release/onig.wasm')),
  );
  const loaded = await new Registry({
    onigLib: Promise.resolve({
      createOnigScanner: (patterns) => new OnigScanner(patterns),
      createOnigString: (s) => new OnigString(s),
    }),
    loadGrammar: async (scope) =>
      scope === 'source.dac'
        ? JSON.parse(
            await readFile(
              resolve(root, 'syntaxes/dac.tmLanguage.json'),
              'utf8',
            ),
          )
        : null,
  }).loadGrammar('source.dac');
  grammar = loaded!;
});

function tokenize(line: string) {
  const { tokens } = grammar.tokenizeLine(line, null);
  return tokens.map((token, i) => ({
    text: line.slice(
      token.startIndex,
      tokens[i + 1]?.startIndex ?? line.length,
    ),
    scope: token.scopes.at(-1)!,
  }));
}

const scopeOf = (line: string, text: string) =>
  tokenize(line).find((t) => t.text === text)?.scope;

test('keywords match the compiler lexer, only as whole words', async () => {
  for (const keyword of keywords)
    expect(scopeOf(`${keyword} x`, keyword)).toBe('keyword.control.dac');
  expect(scopeOf('back', 'back')).not.toBe('keyword.control.dac');
  const hyphen = tokenize('go-back on-x as-is');
  expect(hyphen.some((t) => t.scope === 'keyword.control.dac')).toBe(false);
});

test('numbers, ratios, sizes, versions', () => {
  expect(scopeOf('ratio: 16:9', '16:9')).toBe('constant.numeric.ratio.dac');
  expect(scopeOf('size: 393x852', '393x852')).toBe('constant.numeric.size.dac');
  expect(scopeOf('use acme-ds@3.2', '@3.2')).toBe(
    'constant.numeric.version.dac',
  );
  expect(scopeOf('use acme-ds@3.2.1', '@3.2.1')).toBe(
    'constant.numeric.version.dac',
  );
  expect(scopeOf('gap: -4', '-4')).toBe('constant.numeric.dac');
  expect(scopeOf('opacity: 0.5', '0.5')).toBe('constant.numeric.dac');
});

test('screen variants, profiles, native parts, and part actions', () => {
  expect(scopeOf('screen Pantry.empty extends Pantry', 'extends')).toBe(
    'keyword.control.dac',
  );
  expect(scopeOf('profile android/compact', 'profile')).toBe(
    'keyword.control.dac',
  );
  expect(scopeOf('component AppBottomBar native', 'native')).toBe(
    'keyword.control.dac',
  );
  expect(scopeOf('  parts', 'parts')).toBe('keyword.control.dac');
  expect(scopeOf('  on tap pantry: go Pantry', 'on')).toBe(
    'keyword.control.dac',
  );
  expect(scopeOf('  on tap pantry: go Pantry', 'tap')).toBe(
    'variable.other.dac',
  );
  expect(scopeOf('  on tap pantry: go Pantry', 'go')).toBe(
    'keyword.control.dac',
  );
});

test('tokenizes native parts and actions in context', () => {
  let stack = null;
  for (const line of [
    'component AppBar native',
    '  parts',
    '    leading: IconButton',
    '    trailing: IconButton',
    '  on tap leading: back',
  ]) {
    const result = grammar.tokenizeLine(line, stack);
    stack = result.ruleStack;
    expect(
      result.tokens.some((token) => token.scopes.includes('invalid')),
    ).toBe(false);
  }
});

test('names, properties, strings, comments', () => {
  expect(scopeOf('ListingDetail', 'ListingDetail')).toBe(
    'entity.name.type.dac',
  );
  expect(scopeOf('Button.primary', 'Button')).toBe('entity.name.type.dac');
  expect(scopeOf('  label: "x"', 'label')).toBe('entity.name.tag.dac');
  expect(scopeOf('images: [photo-1]', 'photo-1')).toBe('variable.other.dac');
  const line = 'label: "a \\" b \\q" # note';
  const tokens = tokenize(line);
  expect(tokens.find((t) => t.text === '\\"')?.scope).toBe(
    'constant.character.escape.dac',
  );
  expect(tokens.find((t) => t.text === '\\q')?.scope).toBe(
    'invalid.illegal.escape.dac',
  );
  expect(tokens.at(-1)).toEqual({
    text: '# note',
    scope: 'comment.line.number-sign.dac',
  });
  expect(scopeOf('# screen Foo', '# screen Foo')).toBe(
    'comment.line.number-sign.dac',
  );
});

test('unterminated string does not bleed into the next line', () => {
  const first = grammar.tokenizeLine('label: "oops', null);
  const next = grammar.tokenizeLine('  Stack', first.ruleStack);
  expect(
    next.tokens.some((t) => t.scopes.includes('string.quoted.double.dac')),
  ).toBe(false);
});

async function dacFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && e.name.endsWith('.dac'))
    .map((e) => resolve(e.parentPath, e.name));
}

test('listing fixtures: every keyword token is scoped, nothing else is', async () => {
  const files = await dacFiles(resolve(root, '../../fixtures/listing'));
  expect(files.length).toBeGreaterThan(0);
  const words = new Set<string>(keywords);
  for (const file of files) {
    let stack = null;
    for (const line of (await readFile(file, 'utf8')).split(/\r?\n/)) {
      const result = grammar.tokenizeLine(line, stack);
      stack = result.ruleStack;
      expect(stack.equals(grammar.tokenizeLine('', null).ruleStack)).toBe(true);
      result.tokens.forEach((token, i) => {
        const text = line.slice(
          token.startIndex,
          result.tokens[i + 1]?.startIndex ?? line.length,
        );
        const inStringOrComment = token.scopes.some(
          (s) => s.startsWith('string') || s.startsWith('comment'),
        );
        const isKeyword = token.scopes.includes('keyword.control.dac');
        if (isKeyword) expect(words.has(text.trim())).toBe(true);
        else if (!inStringOrComment && words.has(text.trim()) && text.trim())
          expect.fail(`${file}: unscoped keyword "${text}" in "${line}"`);
      });
    }
  }
});

test('tokenizes every Rasoi screen without invalid scopes', async () => {
  for (const file of await dacFiles(
    resolve(root, '../../examples/rasoi/screens'),
  )) {
    let stack = null;
    for (const line of (await readFile(file, 'utf8')).split(/\r?\n/)) {
      const result = grammar.tokenizeLine(line, stack);
      stack = result.ruleStack;
      expect(
        result.tokens.some((token) =>
          token.scopes.some((scope) => scope.startsWith('invalid')),
        ),
        `${file}: ${line}`,
      ).toBe(false);
    }
  }
});
