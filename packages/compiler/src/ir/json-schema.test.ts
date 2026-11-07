import { readFileSync } from 'node:fs';

import { expect, test } from 'vitest';

import {
  irJsonSchema,
  renderIrJsonSchema,
  SCHEMA_PATH,
} from './json-schema.js';

test('committed schema/ir.schema.json is up to date (run `pnpm ir:schema`)', async () => {
  expect(readFileSync(SCHEMA_PATH, 'utf8')).toBe(await renderIrJsonSchema());
});

test('JSON Schema closes every object and pins the version', () => {
  const text = JSON.stringify(irJsonSchema());
  expect(text).not.toContain('"additionalProperties":true');
  expect(text).toContain('"const":"0.2"');
});
