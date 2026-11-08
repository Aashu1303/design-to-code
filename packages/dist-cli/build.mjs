import { build } from 'esbuild';
import { build as buildApp } from 'vite';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';

await rm('dist', { recursive: true, force: true });
await mkdir('../../dist', { recursive: true });
await buildApp({
  root: resolve('../../apps/preview'),
  plugins: [
    {
      name: 'packaged-live',
      enforce: 'pre',
      async load(id) {
        if (id === resolve('../../apps/preview/src/live.ts'))
          return (await readFile(id, 'utf8')).replace(
            'const hot = import.meta.hot;',
            `const hot = {
          on(_event, callback) { this.stream = new EventSource('/__dac/events'); this.stream.onmessage = event => callback(JSON.parse(event.data)); },
          send() {}, off() { this.stream?.close(); }
        };`,
          );
      },
    },
  ],
  build: { outDir: resolve('dist/app'), emptyOutDir: true },
});
for (const [name, entry] of Object.entries({
  dac: '../cli/src/bin.ts',
  'dac-lsp': '../lsp/src/bin.ts',
  'dac-mcp': '../mcp/src/bin.ts',
}))
  await build({
    entryPoints: [entry],
    outfile: `dist/${name}.mjs`,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node26',
    banner: {
      js: '#!/usr/bin/env node\nimport { createRequire as dacRequire } from "node:module"; const require = dacRequire(import.meta.url);',
    },
    plugins: [
      {
        name: 'packaged-preview',
        setup(build) {
          build.onResolve({ filter: /^\.\/preview\.js$/ }, (args) =>
            args.importer.endsWith('/cli/src/index.ts')
              ? { path: resolve('preview.mjs') }
              : undefined,
          );
        },
      },
    ],
  });
