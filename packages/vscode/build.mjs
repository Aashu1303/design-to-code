import { build } from 'esbuild';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';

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

await build({
  entryPoints: [resolve('../compiler/src/index.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: 'dist/compiler-schemas.mjs',
});
const { FigmaMapping } = await import('./dist/compiler-schemas.mjs');
const names = z
  .array(z.string().regex(/^[a-z][A-Za-z0-9-]*$/))
  .refine((items) => new Set(items).size === items.length);
const schemas = {
  figma: z.toJSONSchema(FigmaMapping),
  enums: z.toJSONSchema(
    z.record(z.string().regex(/^[A-Z][A-Za-z0-9]*$/), names),
  ),
  assets: z.toJSONSchema(z.strictObject({ icons: names, images: names })),
};

await mkdir('dist/schemas', { recursive: true });
for (const [name, schema] of Object.entries(schemas))
  await writeFile(
    resolve('dist/schemas', `${name}.schema.json`),
    `${JSON.stringify(schema, null, 2)}\n`,
  );
await rm('dist/compiler-schemas.mjs');
