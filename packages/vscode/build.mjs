import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

await build({
  entryPoints: ['src/extension.ts'],
  bundle: true,
  external: ['vscode'],
  format: 'cjs',
  platform: 'node',
  outfile: 'dist/extension.js',
});

await build({
  entryPoints: [resolve('../lsp/src/bin.ts')],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  outfile: 'dist/server.js',
});

const schemas = {
  figma: {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    required: ['version', 'components'],
    additionalProperties: false,
    properties: {
      version: { const: '1' },
      components: {
        type: 'object',
        patternProperties: {
          '^[A-Z][A-Za-z0-9]*$': {
            type: 'object',
            required: ['key', 'variants', 'props'],
            additionalProperties: false,
            properties: {
              key: { type: 'string', minLength: 1 },
              slot: { type: 'string', minLength: 1 },
              variants: { type: 'object' },
              props: { type: 'object' },
              parts: { type: 'object' },
            },
          },
        },
        additionalProperties: false,
      },
    },
  },
  enums: {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    patternProperties: {
      '^[A-Z][A-Za-z0-9]*$': {
        type: 'array',
        items: { type: 'string', pattern: '^[a-z][A-Za-z0-9-]*$' },
        uniqueItems: true,
      },
    },
    additionalProperties: false,
  },
  assets: {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    required: ['icons', 'images'],
    additionalProperties: false,
    properties: {
      icons: {
        type: 'array',
        items: { type: 'string', pattern: '^[a-z][A-Za-z0-9-]*$' },
        uniqueItems: true,
      },
      images: {
        type: 'array',
        items: { type: 'string', pattern: '^[a-z][A-Za-z0-9-]*$' },
        uniqueItems: true,
      },
    },
  },
};

await mkdir('dist/schemas', { recursive: true });
for (const [name, schema] of Object.entries(schemas))
  await writeFile(
    resolve('dist/schemas', `${name}.schema.json`),
    `${JSON.stringify(schema, null, 2)}\n`,
  );
