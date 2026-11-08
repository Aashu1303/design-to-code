import { build } from 'esbuild';

await build({
  entryPoints: ['src/extension.ts'],
  bundle: true,
  external: ['vscode'],
  format: 'esm',
  platform: 'node',
  outfile: 'dist/extension.js',
  sourcemap: true,
});
