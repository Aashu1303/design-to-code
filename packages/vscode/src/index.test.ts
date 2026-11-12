import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

const root = resolve(process.cwd());

test('manifest activates dac and exposes the restart command', async () => {
  const manifest = JSON.parse(
    await readFile(resolve(root, 'package.json'), 'utf8'),
  );
  expect(manifest.activationEvents).toContain('onLanguage:dac');
  expect(manifest.contributes.languages[0]).toMatchObject({
    id: 'dac',
    extensions: ['.dac'],
  });
  expect(manifest.contributes.commands).toContainEqual({
    command: 'dac.restartLanguageServer',
    title: 'dac: Restart language server',
  });
  expect(manifest.main).toBe('./dist/extension.js');
  expect(manifest.version).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/);
  expect(manifest.capabilities?.untrustedWorkspaces).toEqual({
    supported: 'limited',
    restrictedConfigurations: ['dac.serverPath'],
  });
  expect(
    manifest.contributes.configuration.properties['dac.serverPath'],
  ).toMatchObject({
    scope: 'machine',
  });
  // Cursor tracks an older VS Code; keep the engine at or below its version.
  expect(manifest.engines.vscode).toBe('^1.125.0');
  expect(manifest.contributes.configurationDefaults['[dac]']).toMatchObject({
    'editor.formatOnSave': true,
    'editor.detectIndentation': false,
  });
  expect(manifest.contributes.grammars[0].path).toBe(
    './syntaxes/dac.tmLanguage.json',
  );
  expect(manifest.contributes.languages[0].configuration).toBe(
    './language-configuration.json',
  );
  expect(manifest.contributes.jsonValidation).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ fileMatch: '**/ds/figma.json' }),
      expect.objectContaining({ fileMatch: '**/ds/enums.json' }),
      expect.objectContaining({ fileMatch: '**/ds/assets.json' }),
    ]),
  );
  const configuration = JSON.parse(
    await readFile(resolve(root, 'language-configuration.json'), 'utf8'),
  );
  expect(JSON.stringify(configuration)).not.toMatch(
    /useTabs|insertSpaces.*false/,
  );
  const re = new RegExp(configuration.indentationRules.increaseIndentPattern);
  for (const line of [
    'screen ListingDetail',
    'component Button native',
    'variant primary',
    'props',
    'state saved',
    '  Stack # note',
    '  Button.primary',
  ])
    expect(re.test(line), line).toBe(true);
  for (const line of ['on tap: back', '  label: "x"', 'use acme-ds@3.2'])
    expect(re.test(line), line).toBe(false);
});

test('manifest paths and engines are consistent', async () => {
  const manifest = JSON.parse(
    await readFile(resolve(root, 'package.json'), 'utf8'),
  );
  expect(manifest.type).toBeUndefined();
  const build = await readFile(resolve(root, 'build.mjs'), 'utf8');
  expect(build).toContain(`outfile: '${manifest.main.replace('./', '')}'`);
  expect(build).toContain("format: 'cjs'");
  for (const path of [
    manifest.contributes.grammars[0].path,
    manifest.contributes.languages[0].configuration,
  ])
    expect(existsSync(resolve(root, path)), path).toBe(true);
  // Types are pinned to the engine's minimum so no newer API slips in.
  expect(manifest.devDependencies['@types/vscode'].replace('~', '^')).toBe(
    manifest.engines.vscode,
  );
});
