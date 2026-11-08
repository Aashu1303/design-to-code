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
});
