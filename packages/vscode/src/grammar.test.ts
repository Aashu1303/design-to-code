import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { Registry } from 'vscode-textmate';
import { loadWASM, OnigScanner, OnigString } from 'vscode-oniguruma';

const root = resolve(process.cwd());

test('grammar scopes dac lexical forms', async () => {
  const wasm = await readFile(
    resolve(
      root,
      '../../node_modules/.pnpm/vscode-oniguruma@2.0.1/node_modules/vscode-oniguruma/release/onig.wasm',
    ),
  );
  await loadWASM(wasm);
  const grammar = await new Registry({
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
  const scopes = grammar!
    .tokenizeLine('screen Home # comment', null)
    .tokens.map((token) => token.scopes.join(' '))
    .join('\n');
  const propertyScopes = grammar!
    .tokenizeLine('title: Button', null)
    .tokens.map((token) => token.scopes.join(' '))
    .join('\n');
  expect(scopes).toContain('keyword.control.dac');
  expect(propertyScopes).toContain('entity.name.tag.dac');
  expect(scopes).toContain('comment.line.number-sign.dac');
});
