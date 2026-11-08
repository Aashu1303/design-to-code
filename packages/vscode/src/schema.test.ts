import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { expect, test } from 'vitest';

const root = resolve(process.cwd());
const dataRoot = resolve(root, '../../examples/rasoi/ds');
const schemaRoot = resolve(root, 'dist/schemas');
const ajv = new Ajv({ strict: false });

test('Rasoi registries validate against generated schemas', async () => {
  for (const name of ['figma', 'enums', 'assets']) {
    const schema = JSON.parse(
      await readFile(resolve(schemaRoot, `${name}.schema.json`), 'utf8'),
    );
    const data = JSON.parse(
      await readFile(resolve(dataRoot, `${name}.json`), 'utf8'),
    );
    const validate = ajv.compile(schema);
    expect(validate(data), `${name}: ${JSON.stringify(validate.errors)}`).toBe(
      true,
    );
  }
});

test('generated Figma schema rejects an invalid prop kind', async () => {
  const schema = JSON.parse(
    await readFile(resolve(schemaRoot, 'figma.schema.json'), 'utf8'),
  );
  const validate = ajv.compile(schema);
  expect(
    validate({
      version: '1',
      components: {
        Button: {
          key: 'key',
          variants: {},
          props: { label: { name: 'Label', kind: 'unknown' } },
        },
      },
    }),
  ).toBe(false);
});
